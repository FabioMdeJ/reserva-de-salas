import { redirect } from "next/navigation";
import LoginForm from "@/app/admin/login/login-form";
import { obterAdministradorAtual } from "@/lib/admin-server";

export default async function AdminLoginPage() {
  if (await obterAdministradorAtual()) redirect("/admin");
  return <LoginForm />;
}
