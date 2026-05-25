import { redirect } from "next/navigation";

export default function DietQualityRedirect() {
  redirect("/dashboard?tab=diet-quality");
}
