import type { Metadata } from "next";
import AuthForm from "@/app/components/AuthForm";

export const metadata: Metadata = { title: "Begin mapping" };

export default function RegisterPage() {
  return (
    <AuthForm mode="register" />
  );
}
