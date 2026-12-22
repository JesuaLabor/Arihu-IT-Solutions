import type { BudgetKey, ServiceKey, TopicKey } from './api'

// All visible copy lives here. Items marked TODO are unconfirmed drafts.

export const site = {
  name: 'Arihu IT Solutions',
  tagline: 'Practical IT for schools, barangays, LGUs and growing businesses.', // TODO: confirm tagline
  // TODO: replace placeholders with real contact details
  contact: {
    phone: 'TODO: phone number',
    email: 'TODO: email address',
    address: 'TODO: office address',
    facebook: 'TODO: Facebook page',
  },
}

export const nav = [
  { to: '/services', label: 'Services' },
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
]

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

export const home = {
  heroTitle: 'IT that keeps your organization running.', // TODO: confirm headline
  heroText:
    'Arihu IT Solutions helps schools, barangays, LGUs and small businesses with managed IT, cloud, custom software, cybersecurity and real-time event tabulation.', // TODO
  why: [
    { title: 'Built for the Philippines', text: 'Pricing in pesos and support that understands schools, barangays and LGUs.' }, // TODO
    { title: 'Plain-language advice', text: 'We explain options clearly, so you can decide with confidence.' }, // TODO
    { title: 'Accountable work', text: 'Clear scope, written quotations and records you can audit.' }, // TODO
  ],
  process: [
    { title: 'Talk', text: 'Tell us what you need through the contact form or a 30-minute consultation.' },
    { title: 'Plan', text: 'We confirm scope and send a written quotation.' },
    { title: 'Deliver', text: 'We set up, run and support the solution.' },
    { title: 'Support', text: 'We stay available after delivery.' }, // TODO
  ],
  ctaTitle: 'Ready to talk?',
  ctaText: 'Book a free 30-minute consultation or send us a message.', // TODO: confirm "free"
}

export const services = [
  { key: 'managed_it', title: 'Managed IT services', text: 'Help desk, device and network upkeep, and backups so your team keeps working.' }, // TODO: confirm scope
  { key: 'cloud', title: 'Cloud and infrastructure', text: 'Email, storage and hosting set up and maintained, with a sensible migration plan.' }, // TODO: confirm scope
  { key: 'software', title: 'Custom software development', text: 'Web and mobile systems built around how your organization actually works.' }, // TODO: confirm scope
  { key: 'cybersecurity', title: 'Cybersecurity', text: 'Security reviews, account hardening and staff awareness basics.' }, // TODO: confirm scope
]

export const tabulation = {
  title: 'Tabulation Solutions',
  intro:
    'Real-time pageant tabulation from ₱3,000 per event, for schools, barangays, LGUs and event organizers. Judges score on phones or tablets, results are computed instantly, and every score is recorded for audit.',
  includedTitle: 'Every package includes',
  included: [
    'Setup of contestants, judges, rounds and criteria before the event',
    'An ARIHU operator running the system on event day',
    'Automatic ranking with tie-break rules',
    'Official PDF results ready to sign',
  ],
  packages: [
    {
      name: 'Basic',
      bestFor: 'School, barangay or small organization pageant (up to 15 contestants, 3–5 judges, 2–3 rounds)',
      includes: 'Event setup; judges score on their own phones; on-site operator; PDF results',
      price: '₱3,000 – ₱6,000',
    },
    {
      name: 'Standard',
      bestFor: 'Municipal pageant, college intramurals, fiesta queen',
      includes:
        'Everything in Basic, plus a rehearsal run, signed judge score sheets, special awards, and live results on screen',
      price: '₱8,000 – ₱15,000',
    },
    {
      name: 'Premium',
      bestFor: 'City or provincial pageant, multi-day events with cuts (e.g. Top 10 → Top 5)',
      includes:
        'Everything in Standard, plus tablets for judges, a second operator, full audit report, and support for preliminaries and finals',
      price: '₱20,000 – ₱40,000+',
    },
  ],
  priceNote: 'The final price within each range depends on the number of contestants, judges and rounds.',
  addOnsTitle: 'Add-ons',
  addOns: [
    { name: 'Tablet rental for judges', price: '₱300 – ₱500 per tablet per day' },
    { name: 'Travel outside the city', price: 'Transport and meals, or a flat ₱1,000 – ₱3,000' },
    { name: 'Extra event day (preliminaries, talent night)', price: '50% of the package price per day' },
    { name: "Rush setup (less than 3 days' notice)", price: '+20% of the package price' },
    { name: 'Event branding on screens and reports (logo and colours)', price: '₱1,000 – ₱2,000' },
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
}

export const about = {
  title: 'About Arihu IT Solutions',
  paragraphs: [
    'Arihu IT Solutions is a Philippine IT company that helps schools, barangays, LGUs and small businesses get dependable technology.', // TODO: confirm
    'We started with Tabulation Solutions, a real-time scoring system for pageants and events, and are growing into managed IT, cloud, software and security work.', // TODO: confirm history
    'We aim to keep things simple: clear scope, honest pricing and support you can reach.', // TODO: confirm
  ],
  facts: [
    { label: 'Founded', value: 'TODO: year' },
    { label: 'Based in', value: 'TODO: city' },
    { label: 'Team', value: 'TODO: team size and names' },
  ],
}

export const privacy = {
  title: 'Privacy notice',
  intro: 'This notice explains how Arihu IT Solutions handles personal data collected through this website, in line with the Philippine Data Privacy Act.',
  sections: [
    { heading: 'What we collect', text: 'Contact and quote forms: your name, email, optional phone and company, service, budget range and message. Consultation bookings: the same details plus the chosen time, topic and notes. Chat: the messages you type into the chat assistant. We also store that you agreed to this notice.' },
    { heading: 'Why we collect it', text: 'To reply to your inquiry, prepare a quotation, hold your consultation slot and answer your questions.' },
    { heading: 'Chat messages are not stored', text: 'Chat messages are sent through our server to the AI provider Arihu uses to generate replies: Anthropic (Claude), Google (Gemini) or xAI (Grok). These providers are based in the United States, so chat text may be processed outside the Philippines. Arihu does not store chats. Please do not share sensitive personal details in chat.' }, // TODO: name the provider you have configured (CHAT_PROVIDER), or your openai_compatible vendor and its country
    { heading: 'Who receives your data', text: 'Arihu staff receive inquiries and bookings by email and in our admin system. The AI provider receives chat text only. We do not sell your data. This website loads its fonts from our own server, not from third parties.' },
    { heading: 'Your rights and contact', text: 'You may ask to see, correct or delete your data. Contact us using the details on the Contact page.' }, // TODO: add data protection officer contact and retention period
  ],
}

export const consentText = 'I agree to the processing of my details as described in the'

export const chat = {
  greeting: 'Hi! Ask me about Arihu IT Solutions, our services or Tabulation Solutions packages.', // TODO
  offline: 'Chat is unavailable right now.',
  throttled: 'You have sent a lot of messages. Please try again later.',
  error: 'Something went wrong.',
}

export const contactAside = {
  next: [
    'We read your message within one business day.', // TODO: confirm response time
    'We reply by email, or call if you left a number.', // TODO: confirm
    'For quotes, we send a written quotation you can review.', // TODO: confirm
  ],
}
