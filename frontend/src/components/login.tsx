"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Building2, Eye, EyeOff, KeyRound, UsersRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { roleName, workspacePath } from "@/lib/display";
import type { Role } from "@/lib/contracts";
import { useLogin, useSession } from "@/lib/queries";
import { Brand, ErrorNotice, Field, PrototypeLabel, Submit, TextInput } from "./common";
import { ThemeSelector } from "./theme";

const schema = z.object({
  email: z.email({ error: "Enter a valid email address." }).max(254),
  password: z.string().min(1, "Enter your password.").max(128, "Password must be 128 characters or fewer."),
});

type LoginData = z.infer<typeof schema>;

export interface DemoAccount {
  role: Role;
  email: string;
  password?: string;
}

export function Login({ demo }: { demo: DemoAccount[] }) {
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  const [selected, setSelected] = useState<DemoAccount | null>(null);
  const session = useSession();
  const login = useLogin();
  const { register, handleSubmit, setValue, setFocus, formState: { errors } } = useForm<LoginData>({
    resolver: zodResolver(schema), defaultValues: { email: "", password: "" },
  });
  useEffect(() => {
    if (session.data) router.replace(workspacePath(session.data.role));
  }, [router, session.data]);

  function choose(account: DemoAccount) {
    login.reset();
    setSelected(account);
    setValue("email", account.email, { shouldValidate: true });
    setValue("password", account.password ?? "", { shouldValidate: false });
    setFocus("password");
  }

  return (
    <main className="login-screen">
      <div className="login-top">
        <Brand />
        <div className="login-top-actions"><PrototypeLabel /><ThemeSelector /></div>
      </div>
      <div className="login-layout">
        <section className="login-form-region" aria-labelledby="sign-in-heading">
          <div className="login-key"><KeyRound size={23} aria-hidden="true" /></div>
          <h1 id="sign-in-heading">Sign in to Salarite</h1>
          <p className="login-subtitle">Access the Virtual HR hiring workspace.</p>
          <form className="form login-form" noValidate onSubmit={handleSubmit((data) => login.mutate(data))}>
            {login.error && <ErrorNotice error={login.error} />}
            {session.error && !login.error && <ErrorNotice error={session.error} retry={() => void session.refetch()} />}
            <Field label="Email address" error={errors.email?.message}>
              {(props) => <TextInput {...props} {...register("email")} placeholder="you@example.com" type="email" autoComplete="username" />}
            </Field>
            <Field label="Password" error={errors.password?.message}>
              {(props) => <div className="password-field">
                <TextInput {...props} {...register("password")} placeholder="Enter your password" type={visible ? "text" : "password"} autoComplete="current-password" />
                <button type="button" aria-label={visible ? "Hide password" : "Show password"} className="icon-button" onClick={() => setVisible(!visible)}>
                  {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>}
            </Field>
            <Submit type="submit" pending={login.isPending} className="login-submit">
              {login.isPending ? "Signing in…" : "Sign in"}<ArrowRight size={16} aria-hidden="true" />
            </Submit>
          </form>
        </section>
        <aside className="demo-panel">
          <div className="demo-heading"><h2>Demo access</h2>
            <p>{demo.some((account) => account.password) ? "Choose an account to fill in its configured credentials."
              : "Choose a demo role, then enter the password configured when the workspace was seeded."}</p>
          </div>
          {demo.map((account) => {
            const Icon = account.role === "employer" ? Building2 : UsersRound;
            const active = selected?.role === account.role;
            return <button type="button" className="demo-option" key={account.role} onClick={() => choose(account)}
              aria-pressed={active} disabled={login.isPending}>
              <span className="demo-icon"><Icon size={19} aria-hidden="true" /></span>
              <span><strong>{roleName[account.role]}</strong><small>{account.email}</small></span>
              <ArrowRight size={16} aria-hidden="true" />
            </button>;
          })}
          <p className="demo-feedback" role="status">{selected && (selected.password ? "Demo credentials filled. Select Sign in." : "Demo email filled. Enter the configured password.")}</p>
        </aside>
      </div>
    </main>
  );
}
