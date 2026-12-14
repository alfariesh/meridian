import type { Division, NewSignal } from "./types.ts";

/**
 * The demo story: a year at Halcyon Roasters, a fictional coffee company.
 * Every name, team and event here is invented for the demo.
 */
export const DEMO_ORG = "Halcyon Roasters";
export const DEMO_YEAR = 2026;

export const DEMO_DIVISIONS: Division[] = [
  { id: "d1", name: "Roastery" },
  { id: "d2", name: "Sourcing" },
  { id: "d3", name: "Cafés" },
  { id: "d4", name: "Online Store" },
  { id: "d5", name: "Brand & Marketing" },
  { id: "d6", name: "Platform" },
  { id: "d7", name: "People" },
  { id: "d8", name: "Finance" },
];

const ROASTERY = "d1";
const SOURCING = "d2";
const CAFES = "d3";
const STORE = "d4";
const BRAND = "d5";
const PLATFORM = "d6";
const PEOPLE = "d7";
const FINANCE = "d8";

type Row = [from: string, to: string, kind: NewSignal["kind"], message: string, author: string];

const ROWS: Row[] = [
  [
    STORE,
    PLATFORM,
    "kudos",
    "The subscription relaunch went live without one lost order. You rebuilt checkout in six weeks and stayed up with us on launch night.",
    "Maya",
  ],
  [
    CAFES,
    ROASTERY,
    "kudos",
    "Weekly cupping calls changed how we talk about coffee at the bar. Every barista now knows each roast by name.",
    "Tomas",
  ],
  [
    BRAND,
    ROASTERY,
    "friction",
    "We announced the Ember holiday blend before roast capacity was confirmed. It sold out in two days and we had nothing left to ship.",
    "Priya",
  ],
  [
    ROASTERY,
    BRAND,
    "friction",
    "We heard about the Ember campaign from Instagram. The two extra shifts that week could have been planned a month earlier.",
    "Jonas",
  ],
  [
    SOURCING,
    FINANCE,
    "friction",
    "Prepayment approval for the Huila co-op took 19 days. Farmers were waiting on us in the middle of harvest.",
    "Lucia",
  ],
  [
    PLATFORM,
    STORE,
    "kudos",
    "Clearest product brief we got all year. Knowing exactly which subscriber flows mattered saved us weeks.",
    "Dev",
  ],
  [
    CAFES,
    PLATFORM,
    "friction",
    "The Saturday POS outage in March hit four shops at brunch. We wrote orders on cups for two hours.",
    "Aiko",
  ],
  [
    FINANCE,
    SOURCING,
    "kudos",
    "The new origin cost sheets are the best forecasting input we have. Month-end has closed two days faster since June.",
    "Henrik",
  ],
  [
    ROASTERY,
    SOURCING,
    "kudos",
    "The Ethiopian naturals you found this spring became our best-rated roast ever. Thank you for fighting for that lot.",
    "Jonas",
  ],
  [
    STORE,
    ROASTERY,
    "kudos",
    "Roast-to-ship went from five days to two. Subscribers noticed and said so in their reviews.",
    "Maya",
  ],
  [
    BRAND,
    CAFES,
    "kudos",
    "Latte art nights were your idea and they filled our feed for a month. The best campaign of the year cost almost nothing.",
    "Priya",
  ],
  [
    CAFES,
    PEOPLE,
    "kudos",
    "The new barista onboarding week means a first shift no longer feels like being thrown in. Turnover at Harbor Street halved.",
    "Tomas",
  ],
  [
    FINANCE,
    STORE,
    "friction",
    "Refunds are still reconciled by hand from an export every Friday. Three people lose an afternoon each week.",
    "Henrik",
  ],
  [
    PLATFORM,
    CAFES,
    "promise",
    "Offline mode for the POS ships before next peak season. A dropped connection should never stop a brunch again.",
    "Dev",
  ],
  [
    BRAND,
    ROASTERY,
    "promise",
    "Campaign calendar shared six weeks ahead, with roast volumes agreed before anything is announced.",
    "Priya",
  ],
  [
    SOURCING,
    ROASTERY,
    "kudos",
    "Sample roasts come back within 48 hours now. We can commit to a lot before competitors have even tasted it.",
    "Lucia",
  ],
  [
    STORE,
    BRAND,
    "kudos",
    "The subscriber welcome series doubled second-month retention. The writing finally sounds like us.",
    "Wren",
  ],
  [
    PLATFORM,
    FINANCE,
    "friction",
    "Budget for the warehouse integration was approved in September for a project planned in February. We lost the summer.",
    "Sam",
  ],
  [
    FINANCE,
    PLATFORM,
    "kudos",
    "The cost dashboard shows cloud spend per product line. First time I could answer the board without a spreadsheet.",
    "Henrik",
  ],
  [
    ROASTERY,
    CAFES,
    "kudos",
    "Your feedback cards on the autumn roast were specific enough to change the profile. That is how it should work.",
    "Ines",
  ],
  [
    CAFES,
    STORE,
    "friction",
    "Customers bring online gift cards to the bar and we still cannot redeem them. We apologise for it every single day.",
    "Aiko",
  ],
  [
    SOURCING,
    BRAND,
    "kudos",
    "The farmer stories you filmed in Huila made our partners proud. Two co-ops asked to share them with their own members.",
    "Lucia",
  ],
  [
    ROASTERY,
    PLATFORM,
    "friction",
    "Roast logs live in one system and inventory in another. We type the same batch numbers twice, for every batch.",
    "Ines",
  ],
  [
    FINANCE,
    SOURCING,
    "promise",
    "Farmer prepayments approved within two working days next harvest. We will agree the limits in January.",
    "Henrik",
  ],
  [
    STORE,
    PLATFORM,
    "kudos",
    "When the payment provider failed on Black Friday you switched us over in eleven minutes. Nobody outside even noticed.",
    "Wren",
  ],
  [
    BRAND,
    STORE,
    "kudos",
    "Sharing live sales during the spring launch let us shift ad spend the same day. More of that, please.",
    "Priya",
  ],
  [
    CAFES,
    ROASTERY,
    "friction",
    "Decaf ran out at three shops in August. We found out when the delivery arrived without it.",
    "Tomas",
  ],
  [
    PEOPLE,
    CAFES,
    "kudos",
    "Shop managers gave the most honest answers in the engagement survey. They shaped the whole new shift-swap policy.",
    "Noor",
  ],
  [
    PLATFORM,
    STORE,
    "kudos",
    "You tested every release with real subscribers before we shipped. Bugs were found on a Tuesday, not on launch day.",
    "Sam",
  ],
  [
    ROASTERY,
    STORE,
    "promise",
    "Roast dates published to the store automatically, so subscribers can see how fresh their bag is.",
    "Jonas",
  ],
  [
    SOURCING,
    FINANCE,
    "kudos",
    "The early-payment pilot with two co-ops worked. They gave us first pick of next season in return.",
    "Mateo",
  ],
  [
    STORE,
    FINANCE,
    "friction",
    "A pricing change needs four sign-offs and takes two weeks. By then the promotion window has passed.",
    "Maya",
  ],
  [
    BRAND,
    PLATFORM,
    "friction",
    "The site redesign was scoped without us and shipped with last year's photography.",
    "Elena",
  ],
  [
    CAFES,
    BRAND,
    "kudos",
    "The neighbourhood posters for each shop felt local, not corporate. Regulars asked if they could buy them.",
    "Aiko",
  ],
  [
    PLATFORM,
    ROASTERY,
    "promise",
    "One batch record, entered once. Roast logs and inventory connected by the end of the second quarter.",
    "Dev",
  ],
  [
    ROASTERY,
    FINANCE,
    "kudos",
    "Approving the second roaster in April was the best decision of the year. We would not have survived December without it.",
    "Ines",
  ],
  [
    STORE,
    PLATFORM,
    "kudos",
    "The new subscriber portal cut support tickets by a third. Pausing a plan now takes ten seconds.",
    "Maya",
  ],
  [
    FINANCE,
    CAFES,
    "friction",
    "Daily cash reports arrive in five different formats. We spend Mondays chasing shops for the numbers.",
    "Clara",
  ],
  [
    CAFES,
    FINANCE,
    "promise",
    "One shared closing checklist for every shop, sent by 9am, starting in January.",
    "Tomas",
  ],
  [
    PLATFORM,
    PEOPLE,
    "friction",
    "It took seven weeks to open two engineering roles. Both candidates we wanted had accepted offers elsewhere.",
    "Sam",
  ],
  [
    SOURCING,
    ROASTERY,
    "friction",
    "Green coffee arrivals were not on the roast schedule, so two containers sat at the port for nine days.",
    "Mateo",
  ],
  [
    BRAND,
    SOURCING,
    "kudos",
    "You let us join the origin trip. Everything we wrote this year is better because we stood in that field.",
    "Elena",
  ],
  [
    STORE,
    CAFES,
    "promise",
    "Gift cards that work in every shop and online by spring. One balance, wherever you are.",
    "Wren",
  ],
  [
    ROASTERY,
    BRAND,
    "kudos",
    "Putting the roasters' names on the bags meant more to the team than any bonus.",
    "Jonas",
  ],
  [
    ROASTERY,
    BRAND,
    "friction",
    "Single origin month promised five coffees. We had green stock for three and found out from the newsletter.",
    "Ines",
  ],
  [
    PLATFORM,
    STORE,
    "promise",
    "A shared on-call rota for launch weeks, so the store team is never alone at midnight again.",
    "Dev",
  ],
  [
    FINANCE,
    PLATFORM,
    "promise",
    "Project budgets confirmed before the quarter starts, not halfway through it.",
    "Clara",
  ],
];

export const DEMO_SIGNALS: NewSignal[] = ROWS.map(([from, to, kind, message, author]) => ({
  from,
  to,
  kind,
  message,
  author,
}));

/** True while a sandbox still holds exactly the seeded story: nothing added, nothing removed. */
export function isUntouchedDemo(
  signals: Array<Pick<NewSignal, "from" | "to" | "kind" | "message">>,
): boolean {
  return (
    signals.length === DEMO_SIGNALS.length &&
    signals.every((s, i) => {
      const seed = DEMO_SIGNALS[i];
      return s.from === seed.from && s.to === seed.to && s.kind === seed.kind && s.message === seed.message;
    })
  );
}
