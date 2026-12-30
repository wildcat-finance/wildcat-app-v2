import { useEffect, useState } from "react"

import { HooksKind } from "@wildcatfi/wildcat-sdk"
import {
  HooksInstance,
  HooksTemplate,
} from "@wildcatfi/wildcat-sdk/dist/access"
import { getAddress } from "viem"

import { useKycMarketAuthorization } from "@/hooks/useKycMarketAuthorization"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import {
  getKycFactoryAddress,
  getV2HooksFactoryAddress,
} from "@/lib/kyc/deployments"
import {
  hasActivePullRoleProvider,
  hasKycCandidatePullProvider,
} from "@/utils/marketCapabilities"

import { NewMarketFormType } from "./useNewMarketForm"
import { useGetBorrowerHooksData } from "../../hooks/useGetBorrowerHooksData"

export function useNewMarketHooksData(form: NewMarketFormType) {
  const { data: hooksData, ...queryData } = useGetBorrowerHooksData()
  const [selectedHooksInstance, setSelectedHooksInstance] = useState<
    HooksInstance | undefined
  >(undefined)
  const [selectedHooksTemplate, setSelectedHooksTemplate] = useState<
    HooksTemplate | undefined
  >(undefined)

  const policyValue = form.watch("policy")
  const marketType = form.watch("marketType")
  const { chainId } = useSelectedNetwork()
  const hooksFactory = getKycFactoryAddress(chainId)
    ? getV2HooksFactoryAddress(chainId)
    : undefined
  const reusedInstance = hooksData?.hooksInstances.find(
    (instance) => instance.address.toLowerCase() === policyValue.toLowerCase(),
  )
  const existingKycTarget =
    hooksFactory &&
    reusedInstance &&
    hasKycCandidatePullProvider(chainId, { hooksInstance: reusedInstance })
      ? { hooksFactory, hooks: getAddress(reusedInstance.address) }
      : undefined
  const existingKyc = useKycMarketAuthorization(
    chainId,
    existingKycTarget,
    true,
  )
  const onlyKyc = existingKyc.data?.onlyKycPullProviders

  useEffect(() => {
    const selectedHooksKind =
      marketType === "standard" ? HooksKind.OpenTerm : HooksKind.FixedTerm
    if (hooksData && policyValue) {
      const { hooksInstances, hooksTemplates } = hooksData
      if (policyValue === "createNewPolicy") {
        if (form.getValues("accessControl") === "existingKycPolicies") {
          form.setValue("accessControl", "")
        }
        const hooksTemplate = hooksTemplates.find(
          (template) =>
            template.kind === selectedHooksKind &&
            template.hooksTemplate.toLowerCase() !==
              "0x7e49CabA6FB53CDc70CD98829731A2b8d76dfc36".toLowerCase(),
        )
        setSelectedHooksInstance(undefined)
        setSelectedHooksTemplate(hooksTemplate)
      } else {
        const hooksInstance = hooksInstances.find(
          (instance) =>
            instance.address.toLowerCase() === policyValue.toLowerCase(),
        )
        setSelectedHooksInstance(hooksInstance)
        setSelectedHooksTemplate(hooksInstance?.hooksTemplate)

        if (hooksInstance) {
          form.setValue(
            "marketType",
            hooksInstance.kind === HooksKind.OpenTerm
              ? "standard"
              : "fixedTerm",
            {
              shouldValidate: true,
            },
          )
          const accessControl = hasActivePullRoleProvider(
            hooksInstance.roleProviders,
          )
            ? "defaultPullProvider"
            : "manualApproval"
          form.setValue(
            "accessControl",
            onlyKyc ? "existingKycPolicies" : accessControl,
          )
          form.setValue("policyName", hooksInstance.name)
        } else {
          form.setValue("policyName", "")
        }
      }
    }
  }, [hooksData, policyValue, onlyKyc, marketType])

  useEffect(() => {
    if (marketType === "standard") {
      form.setValue("allowClosureBeforeTerm", undefined)
      form.setValue("allowTermReduction", undefined)
      form.setValue("fixedTermEndTime", undefined)
      form.clearErrors("fixedTermEndTime")
    }
  }, [marketType, form.setValue, form.clearErrors])

  return {
    selectedHooksInstance,
    selectedHooksTemplate,
    existingKycTarget,
    hooksKind:
      marketType === "standard" ? HooksKind.OpenTerm : HooksKind.FixedTerm,
    hooksInstances: hooksData?.hooksInstances ?? [],
    hooksTemplates: hooksData?.hooksTemplates ?? [],
    ...queryData,
  }
}
