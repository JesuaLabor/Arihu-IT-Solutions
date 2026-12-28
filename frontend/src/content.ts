import type { BudgetKey, MeetingKey, PackageKey, ServiceKey, TopicKey } from './api'

// All visible copy lives here. Items marked TODO are unconfirmed drafts.

export interface Detail {
  label: string
  value: string
}

/** Values that still start with TODO show in development only, so the owner can find them and visitors never see them. */
export const filled = (details: Detail[]) => details.filter((d) => d.value && (import.meta.env.DEV || !d.value.startsWith('TODO')))

export const site = {
  name: 'Arihu IT Solutions',
  tagline: 'Practical IT for schools, barangays, LGUs and growing businesses.', // TODO: confirm tagline
  signAlt: 'The Arihu IT Solutions sign: raised dark lettering and the cube emblem on frosted acrylic, lit in lime.',
  // TODO: replace placeholders with real contact details
  contact: [
    { label: 'Phone', value: 'TODO: phone number' },
    { label: 'Email', value: 'TODO: email address' },
    { label: 'Address', value: 'TODO: office address' },
    { label: 'Facebook', value: 'TODO: Facebook page' },
  ],
}

export const nav = [
  { to: '/services', label: 'Services' },
  { to: '/projects', label: 'Projects' },
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
  { to: '/faq', label: 'FAQ' },
]

export const servicesMenu = { ask: 'Looking for prices?', all: 'All services' }

export const projectsMenu = [
  { to: '/projects', label: 'All projects', icon: 'grid' },
  { to: '/contact', label: 'Ask for a quote', icon: 'file' },
  { to: '/#tabulation', label: 'Try the tabulation', icon: 'tabulation' },
] as const

export const searchText = {
  open: 'Search',
  label: 'Search this website',
  placeholder: 'Search services, projects, answers',
  close: 'Close search',
  count: (n: number) => (n === 1 ? '1 result' : `${n} results`),
  none: 'Nothing found.',
  contact: 'Send us a message',
}

export const serviceOptions: { key: ServiceKey; label: string }[] = [
  { key: 'managed_it', label: 'Managed IT services' },
  { key: 'cloud', label: 'Cloud and infrastructure' },
  { key: 'software', label: 'Custom software development' },
  { key: 'cybersecurity', label: 'Cybersecurity' },
  { key: 'tabulation', label: 'Tabulation Solutions' },
  { key: 'other', label: 'Other' },
]

export const topicOptions: { key: TopicKey; label: string }[] = [
  ...serviceOptions,
  { key: 'tabulation_demo', label: 'Tabulation Solutions demo' },
]

export const budgetOptions: { key: BudgetKey; label: string }[] = [
  { key: 'under_50k', label: 'Under ₱50,000' },
  { key: '50k_200k', label: '₱50,000 to ₱200,000' },
  { key: '200k_500k', label: '₱200,000 to ₱500,000' },
  { key: 'over_500k', label: 'Over ₱500,000' },
  { key: 'not_sure', label: 'Not sure yet' },
]

/** `next` tells the visitor what happens; the confirmation email says the same (bookings/views.py). */
export const meetingOptions: { key: MeetingKey; label: string; next: string }[] = [ // TODO: confirm both
  { key: 'phone', label: 'Phone call', next: 'We will call you on the phone number you gave us.' },
  { key: 'video', label: 'Video call', next: 'We will email you the link for the video call before it starts.' },
]

/** The extra fields of a tabulation quote. */
export const eventForm = {
  title: 'Your event',
  hint: 'If the date is not fixed, give your best guess. For several days, give the first. Leave out what you do not know yet.',
}

export const home = {
  title: ['IT for schools,', 'barangays and LGUs.'], // TODO: confirm headline
  text: 'Arihu IT Solutions looks after your computers, network, cloud and security, builds the software you need, and tabulates pageants live.', // TODO
  book: 'Book a consultation',
  nextFree: 'Next free time:',
  // The brand palette as a table of contents: each chapter owns one colour.
  chapters: [
    { href: '#tabulation', label: 'Try the tabulation', ground: 'on-lime' },
    { href: '#services', label: 'What we do', ground: 'on-offwhite' },
    { href: '#how', label: 'How a job runs', ground: 'on-anthracite' },
    { href: '#prices', label: 'Prices', ground: 'on-white' },
    { href: '#book', label: 'Free times', ground: 'on-obsidian' },
  ],
}

export const demo = {
  title: 'Be the fifth judge.',
  statement: 'Four judges have scored this sample pageant and two candidates are tied. Your score sheet decides the winner.',
  text: 'This is Tabulation Solutions on event day: judges score on their phones, the ranking is computed at once, and every score is kept for audit.',
  prices: 'See prices',
}

/** The score sheet and the ranking board. The sample scores are in scoring.ts. */
export const judgeDemo = {
  sheet: 'Judge 5',
  choose: 'Choose a candidate',
  scoresFor: (name: string) => `Scores for ${name}`,
  of: (max: number) => `of ${max}`,
  yourScore: 'Your score',
  reset: 'Reset scores',
  board: 'Live ranking',
  live: 'Updates live',
  places: ['1st', '2nd', '3rd', '4th'],
  leads: (by: string) => `leads by ${by}`,
  behind: (by: string) => `${by} behind`,
  settled: 'tie settled by question and answer',
  tied: 'Tied',
  note: 'Average of five judges.\nSample event, nothing is saved or sent.', // two lines on a phone, one on desktop
  first: (name: string, total: string) => `${name} is now first with ${total}`,
  shared: (names: string, total: string) => `${names} are tied for first with ${total}`,
}

export const services: { key: ServiceKey; title: string; text: string }[] = [
  { key: 'managed_it', title: 'Managed IT services', text: 'Help desk, device and network upkeep, and backups, so your team keeps working.' }, // TODO: confirm scope
  { key: 'cloud', title: 'Cloud and infrastructure', text: 'Email, storage and hosting, set up and maintained, with a migration plan you can follow.' }, // TODO: confirm scope
  { key: 'software', title: 'Custom software development', text: 'Web and mobile systems built around how your organization actually works.' }, // TODO: confirm scope
  { key: 'cybersecurity', title: 'Cybersecurity', text: 'Security reviews, account hardening and basic security training for your staff.' }, // TODO: confirm scope
  { key: 'tabulation', title: 'Tabulation Solutions', text: 'Live pageant scoring with an operator on event day, from ₱3,000 per event.' },
]

export const servicesMore = 'Services, add-ons and payment terms'

export interface JobStep {
  clause: string
  note: string
  /** Where the job stands, with the amount when money moved. */
  status: { label: string; value?: string }
  lines?: Detail[]
  done?: string[]
}

// One sample job, further along in every step.
const steps: JobStep[] = [
  {
    clause: 'First you tell us what you need.',
    note: 'Through the contact form or a 30-minute consultation.',
    status: { label: 'New request' },
    lines: [{ label: 'Package', value: 'to be confirmed' }],
  },
  {
    clause: 'Then we quote it in writing.',
    note: 'We confirm the scope before any work starts.',
    status: { label: 'Quotation' },
    // Inside the published price ranges below; keep the sums right.
    lines: [
      { label: 'Standard package', value: '₱12,000' },
      { label: 'Tablets for judges, 5\u00a0at\u00a0₱400', value: '₱2,000' },
      { label: 'Total', value: '₱14,000' },
    ],
  },
  {
    clause: 'Then we set it up and run it.',
    note: 'We set up, run and support the solution.',
    status: { label: 'Down payment, 50%', value: '₱7,000 received' },
    done: ['Contestants and criteria loaded', 'Rehearsal run done', 'Judges signed in'],
  },
  {
    clause: 'And we stay after delivery.',
    note: 'We remain available when you need us.', // TODO
    status: { label: 'Balance', value: '₱7,000 paid' },
    done: ['Results signed', 'PDF results released', 'Audit report kept'],
  },
]

export const job = {
  title: 'How a job runs',
  card: 'Sample job',
  event: 'Municipal pageant, 12\u00a0contestants, 5\u00a0judges',
  steps,
}

export const prices = {
  title: ['Pageant tabulation', 'prices'],
  more: 'Add-ons and payment terms',
  rest: 'Everything else is quoted in writing after a free 30-minute consultation.', // TODO: confirm "free"
}

export const consultation = {
  next: 'Next free 30-minute consultation:',
  any: 'Book a free 30-minute consultation.', // TODO: confirm "free"
  word: 'Book',
}

export const tabulation = {
  title: 'Tabulation Solutions',
  statement: 'Real-time pageant tabulation from ₱3,000 per event, for schools, barangays, LGUs and event organizers.',
  text: 'Judges score on phones or tablets, results are computed instantly, and every score is recorded for audit.',
  includedTitle: 'Every package includes',
  included: [
    'Setup of contestants, judges, rounds and criteria before the event',
    'An Arihu operator running the system on event day',
    'Automatic ranking with tie-break rules',
    'Official PDF results ready to sign',
  ],
  packages: [
    {
      key: 'basic' as PackageKey,
      name: 'Basic',
      ground: 'on-offwhite',
      bestFor: 'School, barangay or small organization pageant (up to 15 contestants, 3–5 judges, 2–3 rounds)',
      includes: ['Event setup', 'Judges score on their own phones', 'On-site operator', 'PDF results'],
      price: '₱3,000 – ₱6,000',
    },
    {
      key: 'standard' as PackageKey,
      name: 'Standard',
      ground: 'on-anthracite',
      bestFor: 'Municipal pageant, college intramurals, fiesta queen',
      includes: ['Everything in Basic', 'Rehearsal run', 'Signed judge score sheets', 'Special awards', 'Live results on screen'],
      price: '₱8,000 – ₱15,000',
    },
    {
      key: 'premium' as PackageKey,
      name: 'Premium',
      ground: 'on-lime',
      bestFor: 'City or provincial pageant, multi-day events with cuts (e.g. Top 10 → Top 5)',
      includes: ['Everything in Standard', 'Tablets for judges', 'Second operator', 'Full audit report', 'Support for preliminaries and finals'],
      price: '₱20,000 – ₱40,000+',
    },
  ],
  priceNote: 'The final price within each range depends on the number of contestants, judges and rounds.',
  addOnsTitle: 'Add-ons',
  addOns: [
    { name: 'Tablet rental for judges', price: '₱300\u00a0–\u00a0₱500 per tablet per day' },
    { name: 'Travel outside the city', price: 'Transport and meals, or a flat ₱1,000\u00a0–\u00a0₱3,000' },
    { name: 'Extra event day (preliminaries, talent night)', price: '50% of the package price per day' },
    { name: "Rush setup (less than 3 days' notice)", price: '+20% of the package price' },
    { name: 'Event branding on screens and reports (logo and colours)', price: '₱1,000\u00a0–\u00a0₱2,000' },
  ],
  bookingTitle: 'Payment and booking',
  bookingSteps: [
    'Send your event date, venue, and number of contestants, judges and rounds.',
    'We confirm the package and send a quotation.',
    'A 50% down payment reserves your date.',
    'The balance is paid on event day, before results are released.',
    'Printed backup score sheets are prepared for every event.',
  ],
  demoCta: 'Request a demo',
  demoHref: '/book?topic=tabulation_demo',
  quoteCta: 'Send your event details',
  quoteHref: '/contact?form=quote&service=tabulation',
  packageCta: (name: string) => `Get a quote for ${name}`,
}

export const projects = {
  title: 'Projects',
  text: 'Finished work for schools, barangays, LGUs and businesses.', // TODO: confirm
  loading: 'Loading projects…',
  error: 'We could not load the projects.',
  loadingOne: 'Loading project…',
  errorOne: 'We could not load the project.',
  retry: 'Try again',
  // one sentence, split around its two links
  none: {
    start: 'Our finished projects will be listed here soon. Until then, ',
    services: 'see what we do',
    or: ' or ',
    contact: 'send us a message',
  },
  visit: (host: string) => `Visit ${host}`,
}

/** A project's own page, and the reference it puts on the quote form. */
export const projectPage = {
  problem: 'The problem',
  solution: 'What we built',
  result: 'The result',
  ask: 'Ask for something like this',
  all: 'All projects',
  about: (title: string) => `About: ${title}`,
  remove: 'Remove',
  removeLabel: (title: string) => `Remove ${title} from this request`,
  message: (title: string) => `I saw "${title}" and would like something similar. `,
}

export const about = {
  title: 'About Arihu IT Solutions',
  paragraphs: [
    'Arihu IT Solutions is a Philippine IT company that helps schools, barangays, LGUs and small businesses get dependable technology.', // TODO: confirm
    'We started with Tabulation Solutions, a real-time scoring system for pageants and events, and are growing into managed IT, cloud, software and security work.', // TODO: confirm history
    'We aim to keep things simple: clear scope, honest pricing and support you can reach.', // TODO: confirm
  ],
  whyTitle: 'Why Arihu',
  why: [
    { title: 'Built for the Philippines', text: 'Pricing in pesos and support that understands schools, barangays and LGUs.' }, // TODO
    { title: 'Plain-language advice', text: 'We explain options clearly, so you can decide with confidence.' }, // TODO
    { title: 'Accountable work', text: 'Clear scope, written quotations and records you can audit.' }, // TODO
  ],
  facts: [
    { label: 'Founded', value: 'TODO: year' },
    { label: 'Based in', value: 'TODO: city' },
    { label: 'Team', value: 'TODO: team size and names' },
  ],
}

// Every answer repeats what the other pages say: change both together.
export const faq = {
  title: 'Frequently asked questions',
  items: [
    {
      id: 'services',
      q: 'What does Arihu do?',
      a: 'We look after computers, networks, cloud and security, build custom software, and tabulate pageants live. We work with schools, barangays, LGUs and growing businesses.', // TODO: confirm scope
      link: { to: '/services', label: 'See all services' },
    },
    {
      id: 'tabulation-price',
      q: 'How much does pageant tabulation cost?',
      a: `${tabulation.packages.map((p) => `${p.name} is ${p.price}`).join(', ')}. ${tabulation.priceNote}`,
      link: { to: '/services#tabulation', label: 'Compare the packages' },
    },
    {
      id: 'other-prices',
      q: 'What do your other services cost?',
      a: 'It depends on the work, so we quote it in writing. We confirm the scope before any work starts.',
      link: { to: '/contact', label: 'Ask for a quote' },
    },
    {
      id: 'reserve',
      q: 'How do I reserve a date for my event?',
      a: 'Send your event date, venue, and number of contestants, judges and rounds. We send a quotation, and a 50% down payment reserves your date. The balance is paid on event day, before results are released.',
      link: { to: tabulation.quoteHref, label: tabulation.quoteCta },
    },
    {
      id: 'event-day',
      q: 'Who runs the system on event day?',
      a: 'An Arihu operator runs it with you. Judges score on phones or tablets, and printed backup score sheets are prepared for every event.',
      link: { to: '/book?topic=tabulation_demo', label: 'Request a demo' },
    },
    {
      id: 'consultation',
      q: 'How do I book a consultation?',
      a: 'Pick a free 30-minute time on the booking page, at least a day ahead, and choose a phone or video call. It shows times in your own time zone and sends you a confirmation by email.',
      link: { to: '/book', label: 'Book a consultation' },
    },
    {
      id: 'data',
      q: 'What happens to my details?',
      a: 'We use them to reply, prepare a quotation or hold your consultation slot. Arihu does not store chat messages. You may ask to see, correct or delete your data.',
      link: { to: '/privacy', label: 'Read the privacy notice' },
    },
  ],
}

export const privacy = {
  title: 'Privacy notice',
  intro: 'This notice explains how Arihu IT Solutions handles personal data collected through this website, in line with the Philippine Data Privacy Act.',
  sections: [
    { heading: 'What we collect', text: 'Contact and quote forms: your name, email, optional phone and company, service, budget range and message, and for an event its date, venue, package and the number of contestants, judges and rounds. Consultation bookings: your name, email, phone number (optional for a video call), optional company, the chosen time, phone or video, the topic and your notes. Chat: the messages you type into the chat assistant. We also store that you agreed to this notice.' },
    { heading: 'Why we collect it', text: 'To reply to your inquiry, prepare a quotation, hold your consultation slot and answer your questions.' },
    { heading: 'Arihu does not store chat messages', text: 'Chat messages are sent through our server to the AI provider Arihu uses to generate replies: Anthropic (Claude), Google (Gemini), xAI (Grok), OpenAI (ChatGPT) or DeepSeek. The first four are based in the United States and DeepSeek in China, so chat text may be processed outside the Philippines. Arihu does not store chats, but the AI provider may keep messages for a time under its own policy. Please do not share sensitive personal details in chat.' }, // TODO: name the provider you have configured (CHAT_PROVIDER), or your openai_compatible vendor and its country
    { heading: 'Who receives your data', text: 'Arihu staff receive inquiries and bookings by email and in our admin system, and the company that runs our mailbox carries that email. The AI provider receives chat text only. We do not sell your data. This website loads its fonts from our own server, not from third parties.' },
    { heading: 'Your rights and contact', text: 'You may ask to see, correct or delete your data. Contact us through the Contact page. If a project on this website shows or names you and you want that changed, contact us.' }, // TODO: add data protection officer contact and retention period
  ],
}

export const footer = {
  message: 'Send us a message',
  privacy: 'Privacy',
}

export const consentText = 'I agree to the processing of my details as described in the'

export const chat = {
  launcher: 'Chat with us',
  name: 'ArihuBot',
  greetings: ['Hi there! 👋\nI\'m ArihuBot, Arihu\'s AI assistant.', 'How can I help?'],
  placeholder: 'Type message here',
  // shown until the first message; booking and quoting are pages, because the assistant may do neither
  replies: [
    { label: 'Ask about services', send: 'What services do you offer?' },
    { label: 'Start a project', to: '/book' },
    { label: 'Request a quote', to: '/contact?form=quote' },
  ] as const,
  offline: 'Chat is unavailable right now.',
  throttled: 'You have sent a lot of messages. Please try again later.',
  error: 'Something went wrong.',
}

export const contactAside = {
  detailsTitle: 'Contact details',
  nextTitle: 'What happens next',
  next: [
    'We read your message within one business day.', // TODO: confirm response time
    'We reply by email, or call if you left a number.', // TODO: confirm
    'For quotes, we send a written quotation you can review.', // TODO: confirm
  ],
}
