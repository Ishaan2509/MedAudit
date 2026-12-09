"use client";
import { useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/lib/i18n-store";
import { PRIVACY_EMAIL, PRIVACY_UPDATED, PRIVACY_VERSION } from "./site";

type Section = { h: string; p?: string[]; ul?: string[] };
type Policy = { intro: string; updated: string; sections: Section[]; contactHeading: string; contactWith: (email: string) => string; contactWithout: string; contactLink: string; toggle: string };

const EN: Policy = {
  toggle: "हिन्दी में पढ़ें",
  updated: `Version ${PRIVACY_VERSION} · last updated ${PRIVACY_UPDATED}`,
  intro: "MedAudit helps you understand a hospital bill. To do that we handle personal and health information, so this page explains in plain words what we collect, why, who can see it, and what you can do about it. It describes how the service works today.",
  sections: [
    { h: "What we collect", ul: [
      "Account details: your name and email address, and a password (stored only as a one-way hash, never in readable form). If you sign in with Google, we receive your name, your email address and a Google account identifier. We do not receive your Google password.",
      "Your language choice and notification preference.",
      "Case details you enter: patient name, hospital, city and state, admission and discharge dates, treatment, bill amount, payment status, and insurance details such as the insurer and policy number.",
      "Documents you upload: itemized bills, discharge summaries, lab or radiology reports, prescriptions, insurer letters and similar records, in PDF, JPG or PNG form. These can contain health information.",
      "What the service produces: bill lines read from your documents, audit checks, reviewer decisions, reports, draft letters, notifications, and the consent choices you make.",
      "Activity records: when documents are opened or downloaded and when staff act on a case, kept in an audit log.",
    ] },
    { h: "Why we use it", ul: [
      "To create and secure your account and let you sign in.",
      "To read your bill and records, run checks on the charges, let a trained analyst review the findings and prepare your report.",
      "To email you account messages: a link to confirm your email address and a link to reset your password.",
      "To keep the service safe and to be able to show who accessed what.",
    ], p: ["We do not sell your information, and we do not use it for advertising."] },
    { h: "Who can see your information", ul: [
      "You.",
      "People you choose: if you share a case with someone, they can see that case until the access expires or you remove it.",
      "MedAudit analysts and staff, to review your case. Expert review by an analyst is a separate consent that you can give or withdraw for each case; without it, no human-reviewed report can be published.",
    ], p: ["Other patients cannot see your cases or documents."] },
    { h: "Services that help us run MedAudit", p: ["We use outside providers for specific jobs. Each receives only what that job needs."], ul: [
      "Google Gemini (Google): when a case is accepted, the itemized bill you uploaded is sent to Google's Gemini service so the bill lines can be read automatically. The reading is only a proposal: you confirm it, and the checks and decisions are made by fixed rules and human reviewers.",
      "Google sign-in: if you choose “Continue with Google”.",
      "Resend: delivers our account emails (confirmation and password reset). It receives your email address and your first name.",
      "Cloud hosting and database providers: store the service, your records and your uploaded files.",
    ] },
    { h: "How we protect it", ul: [
      "Uploaded files are encrypted before they are stored.",
      "You must sign in to see anything. Patient accounts can open only their own cases and cases shared with them.",
      "Connections to the service use HTTPS, and the sign-in cookie cannot be read by page scripts.",
      "Access to documents and key actions is recorded in an audit log that is built so changes to it can be detected.",
    ], p: ["No system is perfectly secure. If we learn of a breach that affects you, we will tell you as the law requires."] },
    { h: "Cookies and similar storage", ul: [
      "One sign-in cookie that keeps you signed in. A short-lived cookie is used only while you sign in with Google.",
      "Your browser remembers your language choice.",
      "We do not use advertising or tracking cookies.",
    ] },
    { h: "How long we keep it", p: ["We keep your account and cases until you ask us to delete them. You can ask at any time (see “Your choices” below). We may have to keep a limited record where the law requires it, for example proof of consent."] },
    { h: "Your choices", ul: [
      "See and download your information: use “Download my data” in Settings.",
      "Withdraw optional consents for a case: Settings → Privacy and consent.",
      "Change your language: Profile & settings, at any time.",
      "Ask us to correct or delete your information, or to close your account: contact us using the details below.",
      "Complain: contact us first. You may also approach the Data Protection Board of India once it is operating.",
    ] },
    { h: "Children", p: ["MedAudit is for adults. If you upload a bill or records for a child, you must be that child's parent or legal guardian."] },
    { h: "Not medical or legal advice", p: ["MedAudit supports your decisions about a bill. It does not give medical, legal or insurance advice, and it does not guarantee any result with a hospital or insurer."] },
    { h: "Changes to this policy", p: ["If we change this policy in a way that matters to you, we will update the version and date at the top and tell you in the app."] },
  ],
  contactHeading: "Contact us about privacy",
  contactWith: (email) => `Write to ${email} for any request about your information.`,
  contactWithout: "Contact details for privacy requests will be published on our Contact page. Until then, use the contact route shown there.",
  contactLink: "Contact page",
};

const HI: Policy = {
  toggle: "Read in English",
  updated: `संस्करण ${PRIVACY_VERSION} · अंतिम अपडेट ${PRIVACY_UPDATED}`,
  intro: "MedAudit आपको अस्पताल का बिल समझने में मदद करता है। इसके लिए हम आपकी व्यक्तिगत और स्वास्थ्य संबंधी जानकारी संभालते हैं। इस पृष्ठ पर सरल शब्दों में बताया गया है कि हम क्या इकट्ठा करते हैं, क्यों, उसे कौन देख सकता है और आपके पास क्या विकल्प हैं। यह बताता है कि सेवा आज कैसे काम करती है।",
  sections: [
    { h: "हम क्या जानकारी इकट्ठा करते हैं", ul: [
      "खाते की जानकारी: आपका नाम, ईमेल पता और पासवर्ड (पासवर्ड केवल एकतरफ़ा हैश के रूप में रखा जाता है, पढ़ने योग्य रूप में कभी नहीं)। यदि आप Google से साइन इन करते हैं, तो हमें आपका नाम, ईमेल पता और Google खाते की पहचान मिलती है। हमें आपका Google पासवर्ड नहीं मिलता।",
      "आपकी भाषा की पसंद और सूचना की पसंद।",
      "केस की जो जानकारी आप भरते हैं: मरीज़ का नाम, अस्पताल, शहर और राज्य, भर्ती और छुट्टी की तारीख़ें, इलाज, बिल की राशि, भुगतान की स्थिति, और बीमा की जानकारी जैसे बीमा कंपनी और पॉलिसी नंबर।",
      "आपके अपलोड किए दस्तावेज़: विस्तृत (आइटमवार) बिल, डिस्चार्ज सारांश, लैब या रेडियोलॉजी रिपोर्ट, पर्चे, बीमा कंपनी के पत्र और ऐसे ही अन्य कागज़ात, PDF, JPG या PNG रूप में। इनमें स्वास्थ्य संबंधी जानकारी हो सकती है।",
      "सेवा जो तैयार करती है: आपके दस्तावेज़ों से पढ़ी गई बिल की पंक्तियाँ, जाँच के नतीजे, समीक्षक के निर्णय, रिपोर्ट, मसौदा पत्र, सूचनाएँ और आपकी सहमति के विकल्प।",
      "गतिविधि का रिकॉर्ड: दस्तावेज़ कब खोले या डाउनलोड किए गए और स्टाफ ने केस पर कब क्या किया, यह ऑडिट लॉग में रखा जाता है।",
    ] },
    { h: "हम इसका उपयोग क्यों करते हैं", ul: [
      "आपका खाता बनाने, उसे सुरक्षित रखने और आपको साइन इन करने देने के लिए।",
      "आपका बिल और रिकॉर्ड पढ़ने, शुल्कों की जाँच चलाने, प्रशिक्षित विश्लेषक से निष्कर्षों की समीक्षा कराने और आपकी रिपोर्ट तैयार करने के लिए।",
      "आपको खाते से जुड़े ईमेल भेजने के लिए: ईमेल की पुष्टि का लिंक और पासवर्ड रीसेट का लिंक।",
      "सेवा को सुरक्षित रखने और यह दिखा पाने के लिए कि किसने क्या देखा।",
    ], p: ["हम आपकी जानकारी बेचते नहीं हैं और विज्ञापन के लिए उसका उपयोग नहीं करते।"] },
    { h: "आपकी जानकारी कौन देख सकता है", ul: [
      "आप।",
      "वे लोग जिन्हें आप चुनते हैं: यदि आप कोई केस किसी के साथ साझा करते हैं, तो वह व्यक्ति उस केस को तब तक देख सकता है जब तक पहुँच की अवधि समाप्त न हो या आप उसे हटा न दें।",
      "MedAudit के विश्लेषक और स्टाफ, आपके केस की समीक्षा के लिए। विश्लेषक द्वारा समीक्षा हर केस के लिए एक अलग सहमति है जिसे आप दे या वापस ले सकते हैं; इसके बिना मानव-समीक्षित रिपोर्ट प्रकाशित नहीं की जा सकती।",
    ], p: ["दूसरे मरीज़ आपके केस या दस्तावेज़ नहीं देख सकते।"] },
    { h: "वे सेवाएँ जो MedAudit चलाने में मदद करती हैं", p: ["हम कुछ खास कामों के लिए बाहरी सेवा प्रदाताओं का उपयोग करते हैं। हर एक को केवल उतनी ही जानकारी मिलती है जितनी उस काम के लिए ज़रूरी है।"], ul: [
      "Google Gemini (Google): जब कोई केस स्वीकार किया जाता है, तो आपका अपलोड किया विस्तृत बिल Google की Gemini सेवा को भेजा जाता है ताकि बिल की पंक्तियाँ अपने-आप पढ़ी जा सकें। यह पढ़ना केवल एक सुझाव है: आप उसकी पुष्टि करते हैं, और जाँच व निर्णय तय नियमों और मानव समीक्षकों द्वारा किए जाते हैं।",
      "Google साइन-इन: यदि आप “Google से जारी रखें” चुनते हैं।",
      "Resend: हमारे खाते के ईमेल (पुष्टि और पासवर्ड रीसेट) पहुँचाता है। उसे आपका ईमेल पता और आपका पहला नाम मिलता है।",
      "क्लाउड होस्टिंग और डेटाबेस प्रदाता: सेवा, आपके रिकॉर्ड और अपलोड की गई फ़ाइलों को संग्रहीत करते हैं।",
    ] },
    { h: "हम इसे कैसे सुरक्षित रखते हैं", ul: [
      "अपलोड की गई फ़ाइलें संग्रहीत करने से पहले एन्क्रिप्ट की जाती हैं।",
      "कुछ भी देखने के लिए साइन इन करना ज़रूरी है। मरीज़ के खाते केवल अपने केस और अपने साथ साझा किए गए केस खोल सकते हैं।",
      "सेवा से कनेक्शन HTTPS पर होते हैं, और साइन-इन कुकी को पृष्ठ की स्क्रिप्ट नहीं पढ़ सकतीं।",
      "दस्तावेज़ों तक पहुँच और मुख्य कार्यों का रिकॉर्ड एक ऑडिट लॉग में रखा जाता है, जिसे इस तरह बनाया गया है कि उसमें बदलाव पकड़े जा सकें।",
    ], p: ["कोई भी प्रणाली पूरी तरह सुरक्षित नहीं होती। यदि हमें किसी ऐसे उल्लंघन का पता चलता है जो आपको प्रभावित करता है, तो हम कानून के अनुसार आपको बताएँगे।"] },
    { h: "कुकी और इसी तरह का भंडारण", ul: [
      "एक साइन-इन कुकी, जो आपको साइन इन रखती है। Google से साइन इन करते समय ही एक अल्पकालिक कुकी का उपयोग होता है।",
      "आपका ब्राउज़र आपकी भाषा की पसंद याद रखता है।",
      "हम विज्ञापन या ट्रैकिंग कुकी का उपयोग नहीं करते।",
    ] },
    { h: "हम इसे कितने समय तक रखते हैं", p: ["आपका खाता और केस तब तक रखे जाते हैं जब तक आप उन्हें हटाने के लिए नहीं कहते। आप कभी भी कह सकते हैं (नीचे “आपके विकल्प” देखें)। जहाँ कानून माँगे, वहाँ हमें सीमित रिकॉर्ड रखना पड़ सकता है, जैसे सहमति का प्रमाण।"] },
    { h: "आपके विकल्प", ul: [
      "अपनी जानकारी देखना और डाउनलोड करना: सेटिंग्स में “मेरा डेटा डाउनलोड करें” का उपयोग करें।",
      "किसी केस की वैकल्पिक सहमति वापस लेना: सेटिंग्स → गोपनीयता और सहमति।",
      "अपनी भाषा बदलना: प्रोफ़ाइल और सेटिंग्स में, कभी भी।",
      "अपनी जानकारी सुधारने या हटाने, या खाता बंद करने के लिए कहना: नीचे दिए विवरण पर हमसे संपर्क करें।",
      "शिकायत: पहले हमसे संपर्क करें। भारत का डेटा संरक्षण बोर्ड शुरू होने पर आप उससे भी संपर्क कर सकते हैं।",
    ] },
    { h: "बच्चे", p: ["MedAudit वयस्कों के लिए है। यदि आप किसी बच्चे का बिल या रिकॉर्ड अपलोड करते हैं, तो आपको उस बच्चे का माता-पिता या कानूनी अभिभावक होना चाहिए।"] },
    { h: "यह चिकित्सा या कानूनी सलाह नहीं है", p: ["MedAudit बिल के बारे में आपके निर्णयों में सहायता करता है। यह चिकित्सा, कानूनी या बीमा संबंधी सलाह नहीं देता, और अस्पताल या बीमा कंपनी के साथ किसी नतीजे की गारंटी नहीं देता।"] },
    { h: "इस नीति में बदलाव", p: ["यदि हम इस नीति में कोई ऐसा बदलाव करते हैं जो आपके लिए मायने रखता है, तो हम ऊपर का संस्करण और तारीख़ अपडेट करेंगे और ऐप में आपको बताएँगे।"] },
  ],
  contactHeading: "गोपनीयता के बारे में हमसे संपर्क करें",
  contactWith: (email) => `अपनी जानकारी से जुड़े किसी भी अनुरोध के लिए ${email} पर लिखें।`,
  contactWithout: "गोपनीयता संबंधी अनुरोधों के संपर्क विवरण हमारे संपर्क पृष्ठ पर प्रकाशित किए जाएँगे। तब तक वहाँ दिखाए गए संपर्क माध्यम का उपयोग करें।",
  contactLink: "संपर्क पृष्ठ",
};

export function PolicyBody() {
  const appLanguage = useLanguage();
  const [override, setOverride] = useState<"en" | "hi" | null>(null);
  const lang = override ?? (appLanguage === "Hindi" ? "hi" : "en");
  const policy = lang === "hi" ? HI : EN;
  return (
    <div lang={lang === "hi" ? "hi" : "en"}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-muted">{policy.updated}</p>
        <button type="button" onClick={() => setOverride(lang === "hi" ? "en" : "hi")} className="rounded-full border border-forest/30 px-4 py-1.5 text-sm font-semibold text-forest hover:bg-white">{policy.toggle}</button>
      </div>
      <p className="mt-6">{policy.intro}</p>
      {policy.sections.map((section) => (
        <section key={section.h}>
          <h2>{section.h}</h2>
          {section.p?.map((text) => <p key={text} className="mt-3">{text}</p>)}
          {section.ul ? <ul className="mt-3 list-disc space-y-2 pl-6">{section.ul.map((item) => <li key={item}>{item}</li>)}</ul> : null}
        </section>
      ))}
      <section>
        <h2>{policy.contactHeading}</h2>
        <p className="mt-3">{PRIVACY_EMAIL ? policy.contactWith(PRIVACY_EMAIL) : <>{policy.contactWithout} <Link href="/contact" className="font-semibold text-forest underline underline-offset-4">{policy.contactLink}</Link></>}</p>
      </section>
    </div>
  );
}
