export interface AmbassadorFaq {
  question: string;
  answer: string;
}

export interface AmbassadorTermSection {
  id: string;
  title: string;
  points: string[];
}

export const campusAmbassadorData = {
  eyebrow: "Ambassador Program",
  title: "Bring Winter Hackathon ’26",
  titleAccent: "to your network.",
  heroCopy:
    "Share Winter Hackathon ’26 with your unique registration referral link, give teams 10% OFF, and earn cash prizes. Free to join and open to everyone.",
  highlights: [
    { label: "Hackathon", value: "26–27 Dec 2026" },
    { label: "Closes", value: "25 Dec 2026" },
    { label: "Entry", value: "Free" },
    { label: "Who Can Join", value: "Anyone" },
  ],
  eligibility: [
    "Anyone—students, professionals, or creators (18+ preferred).",
    "Active in college, tech, or online groups.",
    "Honest and clear communication.",
  ],
  responsibilities: [
    {
      title: "Share Your Referral Link",
      description:
        "Post your official registration link (hackathon.hyperlearningtech.in/register?ref=HLTCA...) and posters in your groups.",
    },
    {
      title: "Send to Official Portal",
      description:
        "Teams register and pay directly on hackathon.hyperlearningtech.in/register. Never collect money yourself.",
    },
    {
      title: "Automatic Tracking",
      description:
        "Every paid team applying through your /register?ref= link or entering your HLTCA code is attributed automatically.",
    },
    {
      title: "Share Real Info",
      description: "Use only official posters and details. No spam.",
    },
  ],
  benefits: [
    {
      title: "Cash Prizes",
      description: "Earn cash for every verified paid team.",
    },
    {
      title: "ID & Referral Link",
      description:
        "Get an official HLTCA ID, promo posters, and a unique 10% OFF registration link.",
    },
    {
      title: "Certificate",
      description: "Get a verified Ambassador certificate after the event.",
    },
    {
      title: "No Target",
      description: "No minimum limit—every paid team counts.",
    },
  ],
  workflowSteps: [
    { step: "01", title: "Register", detail: "Fill the short form to join in seconds." },
    {
      step: "02",
      title: "Instant Link",
      detail: "Get your active HLTCA referral code and /register?ref= link right away.",
    },
    {
      step: "03",
      title: "Teams Join",
      detail: "Teams register via your link on our portal and get 10% OFF (₹200 → ₹180).",
    },
    { step: "04", title: "Earn Rewards", detail: "Payments are verified and rewards are tracked automatically." },
  ],
  faqs: [
    {
      question: "Who can apply?",
      answer: "Anyone—students, working professionals, or creators (18+ preferred).",
    },
    {
      question: "Is it free to apply?",
      answer: "Yes, it is 100% free.",
    },
    {
      question: "How quickly do I get my referral link?",
      answer:
        "Instantly upon submitting the registration form. Your HLTCA code and personalised /register?ref= link activate immediately and are also sent to your email.",
    },
    {
      question: "How do teams register?",
      answer:
        "Teams register and pay directly on our official portal (hackathon.hyperlearningtech.in/register) using your referral link or HLTCA code. Never collect fees yourself.",
    },
    {
      question: "What counts as a valid referral?",
      answer:
        "One paid, payment-verified team registration attributed automatically to your referral code.",
    },
    {
      question: "Is there a minimum target?",
      answer: "No. Every verified paid team counts.",
    },
    {
      question: "Do I need to submit referred teams manually?",
      answer:
        "No. Referrals are attributed automatically whenever participants open your personalised link or apply your HLTCA code during checkout.",
    },
  ] satisfies AmbassadorFaq[],
  termsSections: [
    {
      id: "eligibility",
      title: "1. Eligibility",
      points: [
        "Open to anyone (18+ preferred).",
        "Ambassador accounts activate immediately upon valid submission; organisers retain the right to deactivate abusive or fraudulent codes.",
      ],
    },
    {
      id: "conduct",
      title: "2. Rules",
      points: [
        "Never collect fees from participants. All payments happen on hackathon.hyperlearningtech.in/register.",
        "Use only official posters and referral links. No spam or false promises.",
        "Breaking these rules leads to removal from the program.",
      ],
    },
    {
      id: "attribution",
      title: "3. Referral Checks",
      points: [
        "One paid, payment-verified team registration equals one valid referral.",
        "Referral attribution and commissions are recorded only after payment verification against official registration records.",
        "Duplicate, unpaid, or rejected registrations are not counted.",
      ],
    },
    {
      id: "privacy",
      title: "4. Privacy",
      points: [
        "We only collect details needed to review applications and verify referrals.",
        "Keep your private referral link to yourself.",
        "Extra referral data is deleted 90 days after the program ends.",
        "Need data changes or deletion? Email admin@hyperlearningtech.in.",
      ],
    },
  ] satisfies AmbassadorTermSection[],
};
