import { COLORS } from "@/theme/colors"

export const MARKET_BAR_DATA = {
  availableToLend: {
    id: "availableToLend",
    label: "Available to deposit",
    healthyBgColor: COLORS.cornflowerBlue,
    delinquentBgColor: COLORS.cornflowerBlue,
    healthyTextColor: COLORS.white,
    delinquentTextColor: COLORS.white,
  },
  myLoan: {
    id: "myLoan",
    label: "Your Loan",
    healthyBgColor: COLORS.hawkesBlue,
    delinquentBgColor: COLORS.hawkesBlue,
    healthyTextColor: COLORS.blackRock,
    delinquentTextColor: COLORS.blackRock,
  },
  otherLoans: {
    id: "otherLoans",
    label: "Others",
    healthyBgColor: COLORS.iron,
    delinquentBgColor: COLORS.iron,
    healthyTextColor: COLORS.blackRock,
    delinquentTextColor: COLORS.blackRock,
  },
  loaned: {
    id: "loaned",
    label: "Loaned",
    healthyBgColor: COLORS.iron,
    delinquentBgColor: COLORS.iron,
    healthyTextColor: COLORS.blackRock,
    delinquentTextColor: COLORS.blackRock,
  },
}

export const MARKET_BAR_ORDER = {
  healthyBarchartOrder: [
    MARKET_BAR_DATA.availableToLend.id,
    MARKET_BAR_DATA.myLoan.id,
    MARKET_BAR_DATA.otherLoans.id,
  ],
  healthyLegendOrder: [
    MARKET_BAR_DATA.availableToLend.id,
    MARKET_BAR_DATA.myLoan.id,
    MARKET_BAR_DATA.otherLoans.id,
  ],
  otherBarchartOrder: [
    MARKET_BAR_DATA.availableToLend.id,
    MARKET_BAR_DATA.loaned.id,
  ],
  otherLegendOrder: [
    MARKET_BAR_DATA.availableToLend.id,
    MARKET_BAR_DATA.loaned.id,
  ],
}
