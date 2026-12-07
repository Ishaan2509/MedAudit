import { redirect } from "next/navigation";

// Registration lives on the existing sign-in page; this route opens it in "create account" mode.
export default function SignupPage() {
  redirect("/login?mode=signup");
}
