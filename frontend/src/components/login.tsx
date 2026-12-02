"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Building2, Eye, EyeOff, UsersRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type PointerEvent } from "react";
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
  const art = useRef<HTMLDivElement>(null);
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

  function moveArtwork(event: PointerEvent<HTMLElement>) {
    if (event.pointerType !== "mouse" ||
      !window.matchMedia("(min-width: 768px) and (hover: hover) and (prefers-reduced-motion: no-preference)").matches) return;
    art.current?.style.setProperty("--art-x", (16 * (event.clientX / window.innerWidth - .5)) + "px");
    art.current?.style.setProperty("--art-y", (16 * (event.clientY / window.innerHeight - .5)) + "px");
  }

  function resetArtwork() {
    art.current?.style.removeProperty("--art-x");
    art.current?.style.removeProperty("--art-y");
  }

  return (
    <main className="login-screen" onPointerMove={moveArtwork} onPointerLeave={resetArtwork}>
      <div className="login-art" ref={art} aria-hidden="true">
        <div className="login-art-fold login-art-fold-blue" />
        <div className="login-art-fold login-art-fold-violet" />
        <div className="login-art-fold login-art-fold-lilac" />
      </div>
      <header className="login-controls"><ThemeSelector /></header>
      <div className="login-layout">
        <section className="login-form-region" aria-labelledby="sign-in-heading">
          <Brand />
          <h1 id="sign-in-heading">Welcome back</h1>
          <p className="login-subtitle">Sign in to your Virtual HR recruitment workspace.</p>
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
        {demo.length > 0 && <aside className="demo-panel" aria-labelledby="demo-heading">
          <h2 id="demo-heading">Demo access</h2>
          <div className="demo-choices">
          {demo.map((account) => {
            const Icon = account.role === "employer" ? Building2 : UsersRound;
            const active = selected?.role === account.role;
            return <button type="button" className="demo-option" key={account.role} onClick={() => choose(account)}
              aria-pressed={active} disabled={login.isPending}>
              <span className="demo-icon"><Icon size={19} aria-hidden="true" /></span>
              <strong>{roleName[account.role]}</strong>
            </button>;
          })}
          </div>
          <p className="demo-feedback" role="status">{selected && (selected.password ? "Demo credentials filled. Select Sign in." : "Demo email filled. Enter the demo password.")}</p>
        </aside>}
      </div>
      <footer className="login-footer"><PrototypeLabel /></footer>
    </main>
  );
}
