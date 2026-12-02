"use client";

import { useState, type ReactNode } from "react";
import { ErrorNotice, Submit } from "./common";
import { Button } from "./ui/button";
import { Modal } from "./ui/dialog";

export function Confirm({ title, description, label, trigger, onConfirm, pending, error, dangerous }: {
  title: string; description: string; label: string; trigger: ReactNode;
  onConfirm: () => Promise<unknown>; pending: boolean; error: unknown; dangerous?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Modal title={title} description={description} trigger={trigger} open={open}
      onOpenChange={(value) => { if (!pending) setOpen(value); }}>
      {error !== null && error !== undefined && <ErrorNotice error={error} />}
      <div className="form-actions">
        <Button variant="outline" disabled={pending} onClick={() => setOpen(false)}>Go back</Button>
        <Submit variant={dangerous ? "danger" : "primary"} pending={pending}
          onClick={() => void onConfirm().then(() => setOpen(false)).catch(() => {})}>{label}</Submit>
      </div>
    </Modal>
  );
}
