import type { Metadata } from "next";
import { LegalPage } from "@/components/marketing/legal-page";

export const metadata: Metadata = { title: "Foydalanish shartlari" };

export default function TermsPage() {
  return (
    <LegalPage
      title="Foydalanish shartlari"
      updated="17.12.2026"
      sections={[
        {
          heading: "1. Xizmat",
          body: [
            "QARZDOR — bizneslarga mijozlar qarzdorligini hisobga olishda yordam beruvchi dasturiy xizmat. Xizmat buxgalteriya, soliq yoki yuridik maslahat oʻrnini bosmaydi.",
          ],
        },
        {
          heading: "2. Hisob va xavfsizlik",
          body: [
            "Siz hisobingiz maʼlumotlarining maxfiyligi va hisobingiz orqali bajarilgan amallar uchun javobgarsiz. Jamoaga taklif qilingan xodimlarning huquqlarini siz belgilaysiz.",
          ],
        },
        {
          heading: "3. Maʼlumotlar",
          body: [
            "Siz kiritgan maʼlumotlar sizga tegishli. Mijozlaringiz maʼlumotlarini qonuniy asosda va ularning roziligi bilan kiritishingiz shart.",
            "Telegram eslatmalarini faqat rozilik bergan mijozlarga yuborish mumkin; spam yuborish taqiqlanadi.",
          ],
        },
        {
          heading: "4. Obuna va toʻlov",
          body: [
            "Yangi hisoblarga 14 kunlik bepul sinov muddati beriladi. Shundan soʻng xizmatdan foydalanish tanlangan tarif boʻyicha oylik toʻlov asosida davom etadi.",
            "Obuna muddati tugaganda maʼlumotlar oʻchirilmaydi, ammo tizim faqat koʻrish rejimida ishlaydi.",
          ],
        },
        {
          heading: "5. Javobgarlikni cheklash",
          body: [
            "Xizmat “boricha” taqdim etiladi. Biz uzluksiz ishlash uchun barcha choralarni koʻramiz, biroq bilvosita zararlar uchun javobgar emasmiz.",
          ],
        },
      ]}
    />
  );
}
