import type { Metadata } from "next";
import { LegalPage } from "@/components/marketing/legal-page";

export const metadata: Metadata = { title: "Maxfiylik siyosati" };

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Maxfiylik siyosati"
      updated="17.12.2026"
      sections={[
        {
          heading: "1. Qanday maʼlumotlarni yigʻamiz",
          body: [
            "Hisob maʼlumotlari: ism, email, telefon raqami va biznes nomi.",
            "Siz kiritadigan biznes maʼlumotlari: mijozlaringiz, ularning qarzlari va toʻlovlari. Bu maʼlumotlar sizga tegishli; biz ularni faqat xizmatni koʻrsatish uchun saqlaymiz va qayta ishlaymiz.",
            "Telegram eslatmalari uchun: mijozingiz botni ishga tushirganda uning Telegram chat identifikatori va foydalanuvchi nomi.",
          ],
        },
        {
          heading: "2. Maʼlumotlardan foydalanish",
          body: [
            "Maʼlumotlar faqat xizmatni koʻrsatish, hisobingizni himoya qilish va siz yoqgan eslatmalarni yuborish uchun ishlatiladi. Biz maʼlumotlaringizni sotmaymiz va reklama maqsadida uchinchi shaxslarga bermaymiz.",
          ],
        },
        {
          heading: "3. Saqlash va himoya",
          body: [
            "Har bir biznesning maʼlumotlari maʼlumotlar bazasi darajasida boshqa bizneslardan ajratilgan. Parollar shifrlangan holda saqlanadi; toʻlov kartasi maʼlumotlarini saqlamaymiz.",
            "Moliyaviy yozuvlar oʻchirilmaydi — tuzatishlar sabab koʻrsatilgan holda audit jurnaliga yoziladi.",
          ],
        },
        {
          heading: "4. Mijozlaringizning rozilik huquqi",
          body: [
            "Telegram eslatmalari faqat botni oʻzi ishga tushirib, rozilik bildirgan mijozlarga yuboriladi. Mijoz istalgan vaqtda /stop buyrugʻi bilan rozilikni qaytarib olishi mumkin.",
          ],
        },
        {
          heading: "5. Sizning huquqlaringiz",
          body: [
            "Siz istalgan vaqtda maʼlumotlaringizni eksport qilishingiz yoki hisobingizni oʻchirishni soʻrashingiz mumkin. Soʻrovlar uchun biz bilan bogʻlaning.",
          ],
        },
      ]}
    />
  );
}
