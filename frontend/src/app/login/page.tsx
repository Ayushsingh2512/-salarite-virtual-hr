import type { Metadata } from "next";
import { Login, type DemoAccount } from "@/components/login";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  const publishDemo = process.env.EXPOSE_DEMO_ACCOUNTS === "true";
  const demo: DemoAccount[] = [
    {
      role: "employer",
      email: process.env.DEMO_EMPLOYER_EMAIL || "employer@example.com",
      ...(publishDemo && process.env.DEMO_EMPLOYER_PASSWORD ? { password: process.env.DEMO_EMPLOYER_PASSWORD } : {}),
    },
    {
      role: "virtual_hr",
      email: process.env.DEMO_HR_EMAIL || "hr@example.com",
      ...(publishDemo && process.env.DEMO_HR_PASSWORD ? { password: process.env.DEMO_HR_PASSWORD } : {}),
    },
  ];
  return <Login demo={demo} />;
}
