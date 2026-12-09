import type { Pattern } from "./hi-more";

/** Fixed sentences produced by the audit engine, guidance and report pages. */
export const HI_AUDIT: Record<string, string> = {
  "The billed row is not linked to an itemized-bill source reference, so extracted values cannot yet support an arithmetic conclusion.": "यह बिल पंक्ति किसी विस्तृत बिल के स्रोत संदर्भ से जुड़ी नहीं है, इसलिए पढ़े गए मान अभी गणितीय निष्कर्ष का आधार नहीं बन सकते।",
  "The billed rate is not linked to an itemized-bill source reference, so a rate comparison cannot establish an amount at issue.": "बिल की दर किसी विस्तृत बिल के स्रोत संदर्भ से जुड़ी नहीं है, इसलिए दर की तुलना से विवादित राशि तय नहीं की जा सकती।",
  "No service-delivery record is linked yet. This is an information gap, not evidence that the service did not occur.": "सेवा दिए जाने का कोई रिकॉर्ड अभी जुड़ा नहीं है। यह जानकारी की कमी है, इस बात का प्रमाण नहीं कि सेवा दी नहीं गई।",
  "No comparable service line was found within this bill. External or historical claim duplicates were not checked.": "इस बिल में कोई तुलनीय सेवा पंक्ति नहीं मिली। बाहरी या पुराने दावों के दोहराव की जाँच नहीं की गई।",
  "Medicine-specific quantity reconciliation does not apply to this category.": "दवा की मात्रा का मिलान इस श्रेणी पर लागू नहीं होता।",
  "No billed service code is recorded for a code-level comparison.": "कोड के स्तर पर तुलना के लिए कोई बिल किया गया सेवा कोड दर्ज नहीं है।",
  "No package or bundle identifier is recorded for this line. This check is not applicable; package applicability has not been independently established.": "इस पंक्ति के लिए कोई पैकेज पहचान दर्ज नहीं है। यह जाँच लागू नहीं होती; पैकेज की प्रासंगिकता स्वतंत्र रूप से तय नहीं की गई है।",
  "No medical-necessity concern has been raised for automated evaluation.": "स्वचालित मूल्यांकन के लिए चिकित्सकीय आवश्यकता पर कोई आपत्ति नहीं उठाई गई है।",
  "Bed/ICU occupancy intervals and transfer timestamps are not linked. The billed duration cannot be verified.": "बिस्तर/ICU में रहने की अवधि और स्थानांतरण का समय जुड़ा नहीं है। बिल की गई अवधि सत्यापित नहीं हो सकती।",
  "Time-based room or ICU duration check does not apply to this category.": "समय पर आधारित कमरे/ICU अवधि की जाँच इस श्रेणी पर लागू नहीं होती।",
  "The prescription, supply and administration records are not all available. Missing records cannot establish that the medicine was not provided.": "पर्चा, आपूर्ति और दवा देने के सभी रिकॉर्ड उपलब्ध नहीं हैं। रिकॉर्ड न होने से यह साबित नहीं होता कि दवा नहीं दी गई।",
  "Prescribed, issued, administered and return records must be distinguished. The billing basis and any credit for returned units are not yet established.": "लिखी गई, जारी की गई, दी गई और लौटाई गई दवाओं के रिकॉर्ड अलग-अलग पहचाने जाने चाहिए। बिलिंग का आधार और लौटाई इकाइयों का क्रेडिट अभी तय नहीं है।",
  "Room rate applicability requires review": "कमरे की दर की प्रासंगिकता की समीक्षा आवश्यक है",
  "The applicable room category, effective-dated hospital tariff and stay records are not linked.": "लागू कमरे की श्रेणी, प्रभावी तिथि वाला अस्पताल का शुल्क-पत्रक और भर्ती के रिकॉर्ड जुड़े नहीं हैं।",
  "Medicine supply and use require reconciliation": "दवा की आपूर्ति और उपयोग का मिलान आवश्यक है",
  "Prescription, issue, administration, return and credit records are needed to determine the charging basis.": "शुल्क का आधार तय करने के लिए पर्चा, जारी करने, देने, लौटाने और क्रेडिट के रिकॉर्ड चाहिए।",
  "Automated checks are aids to review, not determinations of clinical necessity, legal liability, fraud, coverage or guaranteed savings. Missing records are information gaps, not proof that a service was not performed. Source files are not retained by this demo.": "स्वचालित जाँच समीक्षा में सहायक हैं; वे चिकित्सकीय आवश्यकता, कानूनी देयता, धोखाधड़ी, बीमा कवरेज या पक्की बचत का निर्णय नहीं हैं। रिकॉर्ड का न होना जानकारी की कमी है, सेवा न होने का प्रमाण नहीं। यह डेमो मूल फ़ाइलें नहीं रखता।",
  "Read your report, then choose what you want to do about it": "अपनी रिपोर्ट पढ़ें, फिर तय करें कि आप आगे क्या करना चाहते हैं",
  "Approved by": "स्वीकृतकर्ता",
  "Report ready for patient": "रिपोर्ट मरीज़ के लिए तैयार",
  "Report approved for publication": "रिपोर्ट प्रकाशन के लिए स्वीकृत",
  "Submit a grievance to the insurer": "बीमाकर्ता को शिकायत भेजें",
  "Published": "प्रकाशित",
  "audit": "जाँच",
  "Download (not available yet)": "डाउनलोड (अभी उपलब्ध नहीं)",
  "supporting source links": "सहायक स्रोत लिंक",
  "· billed": "· बिल की गई",
  "automated checks": "स्वचालित जाँच",
};

const list = (s: string) => s;
export const HI_AUDIT_PATTERNS: Pattern[] = [
  [/^The following relevant records are not linked: (.+)\. Their absence does not establish that the service was not performed\.$/, (r) => `ये संबंधित रिकॉर्ड जुड़े नहीं हैं: ${list(r)}। इनका न होना यह साबित नहीं करता कि सेवा नहीं दी गई।`],
  [/^Finding (F-\d+) (rejected|accepted|escalated)$/i, (id, a) => `निष्कर्ष ${id} ${a.toLowerCase() === "rejected" ? "अस्वीकृत" : a.toLowerCase() === "accepted" ? "स्वीकृत" : "आगे भेजा गया"}`],
  [/^· Report v(\d+)$/, (n) => `· रिपोर्ट v${n}`],
  [/^Bill line (LINE-\d+)$/, (id) => `बिल पंक्ति ${id}`],
  [/^· automated result: (.+)$/, (r) => `· स्वचालित परिणाम: ${r}`],
  [/^Automated checks and linked source records \((\d+) checks?, (\d+) links?\)$/, (a, b) => `स्वचालित जाँच और जुड़े स्रोत रिकॉर्ड (${a} जाँच, ${b} लिंक)`],
];
