import { useEffect, useRef, useState } from "react"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import {
  MarketParameters,
  deployToken,
  TokenAmount,
  Token,
  getNextTokenAddress,
  populateDeployToken,
  PartialTransaction,
  getMockArchControllerOwnerContract,
  getHooksFactoryContract,
  WrapperFactory,
  hasDeploymentAddress,
  SupportedChainId,
  kycRoleProviderFactoryAbi,
  typechain,
} from "@wildcatfi/wildcat-sdk"
import {
  DeployMarketStatus,
  FixedTermHooksTemplate,
  FixedTermMarketDeploymentArgs,
  OpenTermHooksTemplate,
  OpenTermMarketDeploymentArgs,
} from "@wildcatfi/wildcat-sdk/dist/access"
import { MarketDeployedEvent } from "@wildcatfi/wildcat-sdk/dist/typechain/HooksFactory"
import { constants } from "ethers"
import { parseUnits } from "ethers/lib/utils"
import { useTranslation } from "react-i18next"
import { getAddress, type Hex, type PublicClient } from "viem"
import { useAccount, usePublicClient } from "wagmi"

import { toastError, toastRequest, toastSuccess } from "@/components/Toasts"
import { QueryKeys } from "@/config/query-keys"
import { useCurrentNetwork } from "@/hooks/useCurrentNetwork"
import { useEthersSigner } from "@/hooks/useEthersSigner"
import {
  sendHooksTransaction,
  type SendHooksTransactionInput,
} from "@/hooks/useHooksTransaction"
import { useSafeTransaction } from "@/hooks/useSafeTransaction"
import {
  getKycFactoryAddress,
  getV2HooksFactoryAddress,
} from "@/lib/kyc/deployments"
import {
  buildAuthorizeHooksTx,
  checkNewKycMarket,
  getMarketKycHooks,
  KycCheckError,
  readKycMarketAuthorization,
  readNewKycBorrowerAccess,
} from "@/lib/kyc/marketAuthorization"
import type { SelectedKycPolicy } from "@/lib/kyc/policyCatalog"
import { useAppDispatch, useAppStore } from "@/store/hooks"
import {
  getCreateMarketSigningDraftScope,
  markCreateMarketDraftDeployed,
} from "@/store/slices/createMarketSigningDraftsSlice/createMarketSigningDraftsSlice"
import { assertSigningNetwork } from "@/utils/assertSigningNetwork"
import { describeContractRevert } from "@/utils/contractErrors"
import { invalidateMarketListQueries } from "@/utils/marketListQueries"
import { isSafeExecutionTimeoutError } from "@/utils/transactions"
import { classifyWalletSignError } from "@/utils/walletErrors"

import { getCreateMarketFormFingerprint } from "../validation/deployFingerprint"

export type DeployNewV2MarketParams = (
  | (Omit<
      FixedTermMarketDeploymentArgs,
      "maxTotalSupply" | "minimumDeposit" | "asset"
    > & {
      maxTotalSupply: number
      minimumDeposit?: number
      assetData: MarketParameters["asset"]
      hooksTemplate: FixedTermHooksTemplate
    })
  | (Omit<
      OpenTermMarketDeploymentArgs,
      "maxTotalSupply" | "minimumDeposit" | "asset"
    > & {
      maxTotalSupply: number
      minimumDeposit?: number
      assetData: MarketParameters["asset"]
      hooksTemplate: OpenTermHooksTemplate
    })
) & {
  timeSigned: number
  mlaTemplateId: number | undefined
  mlaSignature: string
  deployWrapper?: boolean
  deployFingerprint: string
  kycPolicies?: SelectedKycPolicy[]
  kycHooks?: string
}

type DeployV2MarketVariables = DeployNewV2MarketParams & {
  resumeKyc?: boolean
}

const hooksInterface = typechain.IOpenTermHooks__factory.createInterface()

export const useDeployV2Market = () => {
  const { t } = useTranslation()
  const signer = useEthersSigner()
  const client = useQueryClient()
  const { isTestnet, targetChainId, isWrongNetwork } = useCurrentNetwork()
  const publicClient = usePublicClient({ chainId: targetChainId })
  const safeTransaction = useSafeTransaction()
  const {
    connected: isConnectedToSafe,
    sdk: gnosisSafeSDK,
    safe,
  } = safeTransaction

  const waitForTransaction = async (txHash: string) => {
    if (!gnosisSafeSDK) throw Error("No sdk found")
    return gnosisSafeSDK.eth.getTransactionReceipt([txHash]).then((tx) => {
      if (tx) {
        tx.transactionHash = txHash
      }
      return tx
    })
  }

  const waitForSafeTransaction = async (safeTxHash: string) => {
    if (!gnosisSafeSDK) throw Error("No sdk found")
    const resolvedTxHash = await new Promise<string>((resolve) => {
      const check = async () => {
        const transactionBySafeHash =
          await gnosisSafeSDK.txs.getBySafeTxHash(safeTxHash)
        if (transactionBySafeHash?.txHash) {
          resolve(transactionBySafeHash.txHash)
        } else {
          setTimeout(check, 1000)
        }
      }
      check()
    })
    await waitForTransaction(resolvedTxHash)
    return resolvedTxHash
  }

  // Deploy progress survives an MLA-upload failure so a retry can skip the
  // (already successful) deployment. Keyed by salt: a signature belongs to
  // the CREATE2 address its salt produces, so a discarded-and-re-signed
  // attempt (new salt) must never reuse an earlier deployment. The parameter
  // fingerprint is carried alongside because re-signing on the confirmation
  // step keeps the salt: without it, changed settings would be uploaded as an
  // agreement for the market deployed from the previous ones.
  const [deployed, setDeployed] = useState<
    { salt: string; fingerprint: string; market: string } | undefined
  >()
  const dispatch = useAppDispatch()
  const store = useAppStore()
  const { address: account } = useAccount()
  const [pendingKyc, setPendingKyc] = useState<{
    market: string
    salt: string
    step: "kyc" | "borrowerAccess"
  }>()
  const uploadedMlaMarkets = useRef(new Set<string>())

  useEffect(() => {
    setPendingKyc(undefined)
  }, [targetChainId, account])

  type DeployStep =
    | "mockToken"
    | "market"
    | "kyc"
    | "wrapper"
    | "borrowerAccess"

  const getDeploySteps = ({
    includeMockToken,
    includeKyc,
    includeWrapper,
  }: {
    includeMockToken: boolean
    includeKyc: boolean
    includeWrapper: boolean
  }) =>
    [
      ...(includeMockToken ? (["mockToken"] as DeployStep[]) : []),
      "market",
      ...(includeKyc ? (["kyc"] as DeployStep[]) : []),
      ...(includeWrapper ? (["wrapper"] as DeployStep[]) : []),
      ...(includeKyc ? (["borrowerAccess"] as DeployStep[]) : []),
    ] as DeployStep[]

  const getStepToastConfig = (
    steps: ReturnType<typeof getDeploySteps>,
    step: DeployStep,
    messages: { pending: string; success: string; error: string },
  ) => {
    const currentIndex = steps.indexOf(step)
    if (currentIndex === -1) {
      throw new Error(`Unknown deployment step: ${step}`)
    }
    const position = currentIndex + 1
    const total = steps.length

    return {
      pending: `Step ${position}/${total}: ${messages.pending}`,
      success: `Step ${position}/${total}: ${messages.success}`,
      error: `Step ${position}/${total}: ${messages.error}`,
    }
  }

  const describeKycFailure = (error: unknown, fallbackKey: string) => {
    if (error instanceof KycCheckError)
      return t(`borrower.kyc.${error.code}`, error.values)
    if (isSafeExecutionTimeoutError(error)) return t("common.kyc.pending")
    return (
      describeContractRevert(error, kycRoleProviderFactoryAbi) ?? t(fallbackKey)
    )
  }

  const checkKycMarket = async (
    policies: SelectedKycPolicy[],
    borrower: string,
  ) => {
    const factory = getKycFactoryAddress(targetChainId)
    const hooksFactory = getV2HooksFactoryAddress(targetChainId)
    try {
      if (!factory || !hooksFactory || !publicClient)
        throw new KycCheckError("factoryUnavailable")
      await checkNewKycMarket(
        publicClient as PublicClient,
        factory,
        getAddress(borrower),
        hooksFactory,
        policies,
      )
      return true
    } catch (error) {
      toastError(describeKycFailure(error, "borrower.kyc.readError"))
      return false
    }
  }

  const readKyc = async <T>(read: () => Promise<T>) => {
    try {
      return await read()
    } catch (error) {
      if (error instanceof KycCheckError) throw error
      throw new KycCheckError("readError")
    }
  }

  const checkKycHooks = async (hooks: string) => {
    const factory = getKycFactoryAddress(targetChainId)
    const hooksFactory = getV2HooksFactoryAddress(targetChainId)
    try {
      if (!factory || !hooksFactory || !publicClient)
        throw new KycCheckError("factoryUnavailable")
      const state = await readKyc(() =>
        readKycMarketAuthorization(
          publicClient as PublicClient,
          factory,
          { hooks: getAddress(hooks), hooksFactory },
          true,
        ),
      )
      if (state && !state.covered)
        throw new KycCheckError("reserveHelp", { count: state.slotsNeeded })
      return true
    } catch (error) {
      toastError(describeKycFailure(error, "borrower.kyc.readError"))
      return false
    }
  }

  const sendAsBorrower = async (
    borrower: string,
    tx: Pick<SendHooksTransactionInput, "to" | "data" | "intent">,
  ) => {
    const sender = safeTransaction.connected
      ? safeTransaction.safe.safeAddress
      : await signer?.getAddress()
    if (sender?.toLowerCase() !== borrower.toLowerCase())
      throw new KycCheckError("connectBorrower", { address: borrower })
    return sendHooksTransaction({
      ...tx,
      chainId: targetChainId,
      signer,
      safe: {
        connected: safeTransaction.connected,
        chainId: safe?.chainId,
        submitSafeTransaction: safeTransaction.submitSafeTransaction,
        resumeSafeTransaction: safeTransaction.resumeSafeTransaction,
      },
    })
  }

  const authorizeKycHooks = async (market: string, deployTxHash?: string) => {
    const factory = getKycFactoryAddress(targetChainId)
    const hooksFactory = getV2HooksFactoryAddress(targetChainId)
    if (!factory || !hooksFactory || !publicClient)
      throw new KycCheckError("factoryUnavailable")
    const kycClient = publicClient as PublicClient
    const state = await readKyc(async () => {
      if (deployTxHash) {
        await kycClient.waitForTransactionReceipt({
          hash: deployTxHash as Hex,
          timeout: 120_000,
        })
      }
      const target = await getMarketKycHooks(
        kycClient,
        getAddress(market),
        hooksFactory,
      )
      return readKycMarketAuthorization(kycClient, factory, target, false)
    })
    if (!state) throw new KycCheckError("readError")
    if (state.covered) return
    if (!state.factoryApproved) throw new KycCheckError("factoryUnavailable")
    if (!state.enoughSlots)
      throw new KycCheckError("noSlot", {
        used: state.used,
        allowance: state.allowance,
      })
    const hash = await sendAsBorrower(state.borrower, {
      ...buildAuthorizeHooksTx(
        factory,
        hooksFactory,
        state.hooks,
        1,
        state.claims,
      ),
      intent: ["kycAuthorize", state.hooks, "1"],
    })
    const authorized = await readKyc(async () => {
      await kycClient.waitForTransactionReceipt({
        hash: hash as Hex,
        timeout: 120_000,
      })
      return kycClient.readContract({
        address: factory,
        abi: kycRoleProviderFactoryAbi,
        functionName: "isHooksAuthorized",
        args: [state.hooks],
      })
    })
    if (!authorized) throw new KycCheckError("readError")
  }

  const removeBorrowerProvider = async (
    market: string,
    policies: SelectedKycPolicy[],
  ) => {
    const factory = getKycFactoryAddress(targetChainId)
    const hooksFactory = getV2HooksFactoryAddress(targetChainId)
    if (!factory || !hooksFactory || !publicClient)
      throw new KycCheckError("factoryUnavailable")
    const kycClient = publicClient as PublicClient
    const { hooks, borrower, attached } = await readKyc(() =>
      readNewKycBorrowerAccess(
        kycClient,
        factory,
        hooksFactory,
        getAddress(market),
        policies,
      ),
    )
    if (!attached) return
    const hash = await sendAsBorrower(borrower, {
      to: hooks,
      data: hooksInterface.encodeFunctionData("removeRoleProvider", [
        borrower,
      ]) as Hex,
      intent: ["removeRoleProvider", hooks, borrower],
    })
    await readKyc(async () => {
      const receipt = await kycClient.waitForTransactionReceipt({
        hash: hash as Hex,
        timeout: 120_000,
      })
      const provider = await kycClient.readContract({
        address: hooks,
        abi: typechain.IOpenTermHooks__factory.abi,
        functionName: "getRoleProvider",
        args: [borrower],
        blockNumber: receipt.blockNumber,
      })
      if (provider !== 0n) throw new KycCheckError("readError")
    })
  }

  const describeBorrowerAccessFailure = (error: unknown) => {
    if (classifyWalletSignError(error) === "declined") return ""
    if (isWrongNetwork) return t("common.kyc.network")
    return describeKycFailure(error, "borrower.kyc.txFailed")
  }

  const getDeployedMarket = (salt: string) => {
    if (deployed?.salt === salt) return deployed.market
    const draft = account
      ? store.getState().createMarketSigningDrafts.records[
          getCreateMarketSigningDraftScope(account, targetChainId)
        ]
      : undefined
    return draft?.salt === salt ? draft.deployedMarket : undefined
  }

  const {
    mutate: deployNewMarket,
    data: deployResult,
    variables: deployVariables,
    isPending: isDeploying,
    isSuccess,
    isError,
    error: deployError,
  } = useMutation({
    mutationFn: async ({
      hooksTemplate,
      assetData,
      minimumDeposit: minimumDepositNum,
      maxTotalSupply: maxTotalSupplyNum,
      timeSigned,
      mlaTemplateId,
      mlaSignature,
      deployWrapper,
      deployFingerprint,
      kycPolicies,
      kycHooks,
      resumeKyc,
      ...marketParams
    }: DeployV2MarketVariables) => {
      if (!resumeKyc) setPendingKyc(undefined)
      if (!hooksTemplate) throw Error("No hooks template")
      assertSigningNetwork({
        targetChainId,
        expectedChainId: hooksTemplate.chainId,
        signer,
        safeConnected: isConnectedToSafe,
        safeChainId: safe?.chainId,
      })
      if (!signer) throw Error("No signer")

      const newKycPolicies = marketParams.hooksAddress ? undefined : kycPolicies
      const includeMockTokenStep = !!isTestnet && !isConnectedToSafe
      const deploymentSteps = getDeploySteps({
        includeMockToken: includeMockTokenStep,
        includeKyc: !!newKycPolicies,
        includeWrapper: !!deployWrapper,
      })
      // A deployment is only reusable if it was made for this exact salt -
      // in-memory for same-session retries, from the persisted signing draft
      // for retries after a reload.
      const draftScopeAddress = hooksTemplate.signerAddress?.toLowerCase()
      const persistedDraft = draftScopeAddress
        ? store.getState().createMarketSigningDrafts.records[
            getCreateMarketSigningDraftScope(draftScopeAddress, targetChainId)
          ]
        : undefined
      const alreadyDeployedWithOtherParams = () => {
        throw Error(
          "A market was already deployed for this signature with different settings. Restore those settings to complete its agreement, or start a new market.",
        )
      }
      let reusableMarket: string | undefined
      if (deployed?.salt === marketParams.salt) {
        if (deployed.fingerprint !== deployFingerprint) {
          alreadyDeployedWithOtherParams()
        }
        reusableMarket = deployed.market
      } else if (
        persistedDraft?.salt === marketParams.salt &&
        persistedDraft.deployedMarket
      ) {
        if (
          getCreateMarketFormFingerprint(persistedDraft.formValues) !==
          deployFingerprint
        ) {
          alreadyDeployedWithOtherParams()
        }
        reusableMarket = persistedDraft.deployedMarket
      }
      // The optional wrapper and the KYC authorization already completed.
      // Retrying this signature must never deploy a second market or wrapper.
      const retryingRemoval = resumeKyc && pendingKyc?.step === "borrowerAccess"
      if (
        retryingRemoval &&
        (!newKycPolicies || reusableMarket !== pendingKyc.market)
      )
        throw new KycCheckError("readError")
      let marketAddress: string | undefined
      let deployTxHash: string | undefined
      if (reusableMarket) {
        marketAddress = reusableMarket
      }
      if (!marketAddress) {
        // The salt fully determines the CREATE2 market address, so the chain
        // is the authority on whether this deployment already happened - a
        // Safe transaction can execute after every tab observing it closed,
        // leaving both the in-memory state and the draft unmarked. Anything
        // found at the predicted address is exactly the market the signed
        // MLA binds: changed params mean a different salt and address.
        try {
          const lookupFactory = getHooksFactoryContract(targetChainId, signer)
          const predicted: string = await lookupFactory.computeMarketAddress(
            marketParams.salt,
          )
          if ((await lookupFactory.provider.getCode(predicted)) !== "0x") {
            marketAddress = predicted
            setDeployed({
              salt: marketParams.salt,
              fingerprint: deployFingerprint,
              market: predicted,
            })
            if (draftScopeAddress) {
              dispatch(
                markCreateMarketDraftDeployed({
                  address: draftScopeAddress,
                  chainId: targetChainId,
                  salt: marketParams.salt,
                  deployedMarket: predicted,
                }),
              )
            }
          }
        } catch {
          // Best-effort lookup: on RPC failure fall through to the deploy
          // path, which reverts harmlessly if the market already exists.
        }
      }
      const marketExisted = !!marketAddress
      if (!marketAddress) {
        const borrowerAddress = hooksTemplate.signerAddress
        if (
          newKycPolicies &&
          borrowerAddress &&
          !(await checkKycMarket(newKycPolicies, borrowerAddress))
        ) {
          throw Error("KYC market check failed")
        }
        if (
          marketParams.hooksAddress &&
          kycHooks &&
          !(await checkKycHooks(kycHooks))
        ) {
          throw Error("KYC market check failed")
        }
        const useGnosisMultiSend = isConnectedToSafe && isTestnet

        let asset: Token
        const gnosisTransactions: PartialTransaction[] = []
        console.log(
          `useDeployMarket :: isTestnet: ${isTestnet} :: isConnectedToSafe: ${isConnectedToSafe} :: gnosisSafeSDK: ${!!gnosisSafeSDK}`,
        )
        if (isTestnet) {
          if (isConnectedToSafe) {
            const { chainId } = hooksTemplate
            const address = await signer.getAddress()
            asset = new Token(
              chainId,
              await getNextTokenAddress(chainId, signer, address),
              assetData.name,
              assetData.symbol,
              18,
              true,
              signer,
            )
            gnosisTransactions.push(
              await populateDeployToken(
                chainId,
                signer,
                assetData.name,
                assetData.symbol,
              ),
            )
          } else {
            asset = await toastRequest(
              deployToken(
                targetChainId,
                signer,
                assetData.name,
                assetData.symbol,
              ).then((result) => result.token),
              getStepToastConfig(deploymentSteps, "mockToken", {
                pending: "Deploying Mock Token..",
                success: "Mock Token Deployed Successfully!",
                error: "Mock Token Deployment Failed.",
              }),
            )
          }
        } else {
          asset = assetData
        }

        const maxTotalSupply = new TokenAmount(
          parseUnits(maxTotalSupplyNum.toString(), asset.decimals),
          asset,
        )

        const minimumDeposit = asset.parseAmount(minimumDepositNum ?? 0)

        if (!borrowerAddress) throw Error(`Borrower not found`)
        // 1. Ensure borrower is registered on the arch-controller.
        // For the testnet deployment, anyone can register a borrower
        if (!hooksTemplate.isRegisteredBorrower) {
          if (isTestnet) {
            const archControllerOwner = getMockArchControllerOwnerContract(
              hooksTemplate.chainId,
              signer,
            )
            if (isConnectedToSafe) {
              gnosisTransactions.push({
                to: archControllerOwner.address,
                data: archControllerOwner.interface.encodeFunctionData(
                  "registerBorrower",
                  [borrowerAddress],
                ),
                value: "0",
              })
            } else {
              await toastRequest(
                archControllerOwner.registerBorrower(borrowerAddress),
                {
                  pending: "Prerequisite: Registering borrower...",
                  success: "Prerequisite: Borrower registered",
                  error: "Prerequisite: Borrower registration failed",
                },
              )
            }
          } else {
            toastError("Must Be Registered Borrower")
            throw Error("Not Registered Borrower")
          }
        }

        const send = async () => {
          const x = marketParams as Parameters<
            typeof hooksTemplate.previewDeployMarket
          >[0]
          const params = {
            ...x,
            maxTotalSupply,
            minimumDeposit,
            asset,
          }
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const preview = hooksTemplate.previewDeployMarket(params as any)
          if (preview.status !== DeployMarketStatus.Ready) {
            throw Error(`Market not ready : ${preview.status}`)
          }
          const hooksFactory = getHooksFactoryContract(
            hooksTemplate.chainId,
            signer,
          )
          if (useGnosisMultiSend) {
            const data =
              preview.fn === "deployMarket"
                ? hooksFactory.interface.encodeFunctionData(
                    "deployMarket",
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    preview.args as any,
                  )
                : hooksFactory.interface.encodeFunctionData(
                    "deployMarketAndHooks",
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    preview.args as any,
                  )

            gnosisTransactions.push({
              data,
              to: hooksFactory.address,
              value: "0",
            })

            console.log("Sending Gnosis transactions:", gnosisTransactions)

            const tx = await gnosisSafeSDK.txs.send({
              txs: gnosisTransactions,
            })
            console.log("Transaction sent, result:", tx)

            const checkTransaction = async () => {
              const transactionBySafeHash =
                await gnosisSafeSDK.txs.getBySafeTxHash(tx.safeTxHash)

              if (transactionBySafeHash?.txHash) {
                console.log(
                  `Transaction confirmed. txHash: ${transactionBySafeHash.txHash}`,
                )
                return transactionBySafeHash.txHash
              }
              console.log("Transaction pending, rechecking in 1 second...")
              return new Promise<string>((res) => {
                setTimeout(async () => res(await checkTransaction()), 1000)
              })
            }

            const txHash = await checkTransaction()

            if (txHash) {
              console.log(`Waiting for transaction with txHash: ${txHash}`)
              const receipt = await waitForTransaction(txHash)
              console.log("Transaction confirmed, receipt received.")
              return receipt
            }
            console.error("Failed to retrieve txHash.")
            throw new Error("Transaction failed or hash not found.")
          } else {
            // const exec = (...args: any[]) => hooksFactory[preview.fn]()
            const tx = await (preview.fn === "deployMarket"
              ? hooksFactory.deployMarket(...preview.args)
              : hooksFactory.deployMarketAndHooks(...preview.args))
            return tx.wait()
          }
        }

        const receipt = await toastRequest(
          send(),
          getStepToastConfig(deploymentSteps, "market", {
            pending: "Deploying Market..",
            success: "Market Deployed Successfully!",
            error: "Market Deployment Failed.",
          }),
        )
        deployTxHash = receipt.transactionHash
        const marketDeployedTopic =
          hooksTemplate.contract.interface.getEventTopic("MarketDeployed")

        const log = receipt.logs.find(
          (l) => l.topics[0] === marketDeployedTopic,
        )!

        const event = hooksTemplate.contract.interface.decodeEventLog(
          "MarketDeployed",
          log.data,
          log.topics,
        ) as unknown as MarketDeployedEvent["args"]
        marketAddress = event.market
        setDeployed({
          salt: marketParams.salt,
          fingerprint: deployFingerprint,
          market: marketAddress,
        })
        // Persist deploy progress on the signing draft (if one exists) so a
        // reload can resume with the MLA upload instead of re-deploying into
        // an already-occupied CREATE2 address. No-ops for EOA flows, which
        // have no draft.
        if (draftScopeAddress) {
          dispatch(
            markCreateMarketDraftDeployed({
              address: draftScopeAddress,
              chainId: targetChainId,
              salt: marketParams.salt,
              deployedMarket: marketAddress,
            }),
          )
        }
      }

      const alreadyUploaded = (response: Response) =>
        response.status === 409 && !!newKycPolicies && marketExisted
      const doSubmit = async () => {
        if (mlaTemplateId === undefined) {
          console.log(`Declining MLA for market ${marketAddress.toLowerCase()}`)
          const response = await fetch(
            `/api/mla/${marketAddress.toLowerCase()}/decline?chainId=${targetChainId}`,
            {
              method: "POST",
              body: JSON.stringify({
                chainId: targetChainId,
                signature: mlaSignature,
                timeSigned,
              }),
            },
          )
          if (alreadyUploaded(response)) return true
          if (response.status !== 200) throw Error("Failed to submit MLA")
          return true
        }
        console.log(`Submitting MLA for market ${marketAddress.toLowerCase()}`)
        const response = await fetch(
          `/api/mla/${marketAddress.toLowerCase()}?chainId=${targetChainId}`,
          {
            method: "POST",
            body: JSON.stringify({
              mlaTemplate: mlaTemplateId,
              signature: mlaSignature,
              timeSigned,
              chainId: targetChainId,
            }),
          },
        )
        if (alreadyUploaded(response)) return true
        if (response.status !== 200) throw Error("Failed to submit MLA")
        return true
      }
      const uploadMla = () =>
        toastRequest(doSubmit(), {
          success: "MLA selection uploaded successfully",
          error: "Failed to upload MLA selection",
          pending: "Uploading MLA selection...",
        })

      if (newKycPolicies && !retryingRemoval) {
        const marketKey = marketAddress.toLowerCase()
        if (!uploadedMlaMarkets.current.has(marketKey)) {
          await uploadMla()
          uploadedMlaMarkets.current.add(marketKey)
        }
        setPendingKyc({
          market: marketAddress,
          salt: marketParams.salt,
          step: "kyc",
        })
        const kycToast = getStepToastConfig(deploymentSteps, "kyc", {
          pending: t("borrower.kyc.deployPending"),
          success: t("borrower.kyc.authorized"),
          error: t("borrower.kyc.deployInterrupted"),
        })
        await toastRequest(authorizeKycHooks(marketAddress, deployTxHash), {
          ...kycToast,
          getErrorMessage: (error) =>
            `${kycToast.error} ${describeKycFailure(
              error,
              "borrower.kyc.txFailed",
            )}`,
        })
        setPendingKyc(undefined)
        client.invalidateQueries({
          queryKey: QueryKeys.Kyc.GET_KYC_CAPACITY(targetChainId),
        })
        client.invalidateQueries({
          queryKey: QueryKeys.Kyc.GET_KYC_HOOKS_AUTHORIZATION(targetChainId),
        })
      }

      if (deployWrapper && !retryingRemoval) {
        const chainId = hooksTemplate.chainId as SupportedChainId
        if (
          !hasDeploymentAddress(chainId, "Wildcat4626WrapperFactory") ||
          !marketAddress
        ) {
          throw Error("Wrapper factory not available on this chain")
        }

        const existingWrapper = await WrapperFactory.getWrapperForMarket(
          chainId,
          signer,
          marketAddress,
        )

        if (existingWrapper === constants.AddressZero) {
          await toastRequest(
            (async () => {
              if (isConnectedToSafe) {
                if (!gnosisSafeSDK) throw Error("No sdk found")
                const tx = WrapperFactory.populateCreateWrapper(
                  chainId,
                  signer,
                  marketAddress,
                )
                const { safeTxHash } = await gnosisSafeSDK.txs.send({
                  txs: [tx],
                })
                await waitForSafeTransaction(safeTxHash)
                return safeTxHash
              }

              const { wrapper } = await WrapperFactory.createWrapper(
                chainId,
                signer,
                marketAddress,
              )
              return wrapper
            })(),
            getStepToastConfig(deploymentSteps, "wrapper", {
              pending: "Deploying Wrapper..",
              success: "Wrapper Deployed Successfully!",
              error: "Wrapper Deployment Failed.",
            }),
          )
        } else {
          const { success } = getStepToastConfig(deploymentSteps, "wrapper", {
            pending: "Deploying Wrapper..",
            success: "Wrapper Deployed Successfully!",
            error: "Wrapper Deployment Failed.",
          })
          toastSuccess(`${success} (already deployed)`)
        }
      }

      if (newKycPolicies) {
        // The market already exists even if the final signature is declined.
        if (!retryingRemoval)
          invalidateMarketListQueries({ client, chainId: targetChainId })
        setPendingKyc({
          market: marketAddress,
          salt: marketParams.salt,
          step: "borrowerAccess",
        })
        const messages = getStepToastConfig(deploymentSteps, "borrowerAccess", {
          pending: t("borrower.kyc.removeAccessPending"),
          success: t("borrower.kyc.removeAccessDone"),
          error: t("borrower.kyc.removeAccessInterrupted"),
        })
        await toastRequest(
          removeBorrowerProvider(marketAddress, newKycPolicies),
          {
            ...messages,
            getErrorMessage: (error) =>
              `${messages.error} ${describeBorrowerAccessFailure(
                error,
              )}`.trim(),
          },
        )
        setPendingKyc(undefined)
      } else {
        await uploadMla()
      }
      return { kycAuthorized: !!newKycPolicies }
    },
    onSuccess: (result, variables) => {
      const { chainId, signerAddress } = variables.hooksTemplate
      if (result.kycAuthorized) {
        client.invalidateQueries({
          queryKey: QueryKeys.Borrower.GET_POLICY(chainId),
        })
        client.invalidateQueries({
          queryKey: QueryKeys.Kyc.GET_ROLE_PROVIDER_ATTACHMENT(chainId),
        })
        client.invalidateQueries({
          queryKey: QueryKeys.Markets.GET_MARKET(chainId),
        })
      }
      client.invalidateQueries({
        queryKey: QueryKeys.Borrower.GET_CONTROLLER(chainId, signerAddress),
      })
      invalidateMarketListQueries({ client, chainId })
      client.invalidateQueries({
        queryKey: QueryKeys.Borrower.GET_BASIC_BORROWER_DATA(
          chainId,
          signerAddress?.toLowerCase(),
        ),
      })
      client.invalidateQueries({
        queryKey: QueryKeys.Kyc.GET_KYC_HOOKS_AUTHORIZATION(chainId),
      })
    },
    onError(error) {
      console.log(error)
    },
  })

  if (deployError?.message === "Failed to upload MLA selection") {
    console.log("Failed to upload MLA selection")
  }

  const retryKyc = () => {
    if (pendingKyc && deployVariables && !isDeploying) {
      deployNewMarket({ ...deployVariables, resumeKyc: true })
    }
  }

  const isRemovingBorrower = pendingKyc?.step === "borrowerAccess"
  let kycErrorMessage: string | undefined
  if (pendingKyc && deployError) {
    kycErrorMessage = isRemovingBorrower
      ? describeBorrowerAccessFailure(deployError)
      : describeKycFailure(deployError, "borrower.kyc.txFailed")
  }

  return {
    deployNewMarket,
    isDeploying,
    isSuccess,
    isError,
    kycPending: !!pendingKyc,
    pendingKycMarket: pendingKyc?.market,
    pendingKycSalt: pendingKyc?.salt,
    retryKyc,
    kycAuthorized: !!deployResult?.kycAuthorized,
    kycErrorMessage,
    isRemovingBorrower,
    checkKycMarket,
    checkKycHooks,
    getDeployedMarket,
  }
}
