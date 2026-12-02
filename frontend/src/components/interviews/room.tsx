"use client";

import { ArrowLeft, CirclePlay, Mic, MicOff, PhoneOff, Send, Video, VideoOff } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";

import { api } from "@/lib/api";
import type { Interview } from "@/lib/contracts";
import { initials, labels } from "@/lib/display";
import { useAccount, useInterview, useWrite } from "@/lib/queries";
import { Empty, ErrorNotice, PageHeading, Panel, Skeleton, Status, Submit, TextInput, Time } from "../common";
import { Confirm } from "../confirm";
import { Button } from "../ui/button";
import { modeIcons } from "./mode-icons";
import { InterviewFeedback } from "./feedback";

function ChatSimulation() {
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState<string[]>([]);
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!message.trim()) return;
    setMessages((current) => [...current, message.trim()]);
    setMessage("");
  }
  return <div className="chat">
    <div className="chat-log" role="log" aria-label="Local demonstration messages">
      {messages.length === 0 && <p>No demo messages yet. Type a message to preview it locally.</p>}
      {messages.map((text, index) => <div className="chat-message" key={index}><span>You · local demo</span><p>{text}</p></div>)}
    </div>
    <form onSubmit={send} className="chat-form">
      <TextInput aria-label="Local demonstration message" placeholder="Type a local demo message…" maxLength={500} value={message}
        onChange={(event) => setMessage(event.target.value)} />
      <Button type="submit" disabled={!message.trim()} aria-label="Send local demo message"><Send size={16} />Send</Button>
    </form>
  </div>;
}

function MediaSimulation({ interview, name }: { interview: Interview; name: string }) {
  const [microphone, setMicrophone] = useState(false);
  const [camera, setCamera] = useState(false);
  const video = interview.mode === "video";
  return <>
    <div className={video ? "video-panels" : "voice-panel"}>
      <div className="participant"><span className="participant-avatar">{initials(interview.candidate_name)}</span>
        <strong>{interview.candidate_name}</strong><small>Simulated participant</small></div>
      {video && <div className="participant"><span className="participant-avatar">{initials(name)}</span>
        <strong>{name} (you)</strong><small>{camera ? "Demo camera on" : "Demo camera off"}</small></div>}
    </div>
    <div className="media-controls">
      <Button variant="outline" aria-label="Toggle demo microphone" aria-pressed={microphone} onClick={() => setMicrophone(!microphone)}>
        {microphone ? <Mic size={18} /> : <MicOff size={18} />} Microphone
      </Button>
      {video && <Button variant="outline" aria-label="Toggle demo camera" aria-pressed={camera} onClick={() => setCamera(!camera)}>
        {camera ? <Video size={18} /> : <VideoOff size={18} />} Camera
      </Button>}
    </div>
  </>;
}

function SessionPanel({ interview }: { interview: Interview }) {
  const user = useAccount();
  const start = useWrite(() => api.interviewAction(interview.id, "start"), "interviews", "Simulated interview started.");
  const complete = useWrite(() => api.interviewAction(interview.id, "complete"), "interviews", "Interview completed.");
  const Icon = modeIcons[interview.mode];
  const active = interview.status === "in_progress";
  const scheduled = interview.status === "scheduled";
  const terminal = !active && !scheduled;
  return <Panel title={labels[interview.mode] + " simulation"} description="Demo only. No audio, video, or messages are transmitted."
    action={<Status value={interview.status} />}>
    <div className="panel-body">
      {scheduled && <>
        {start.error && <ErrorNotice error={start.error} />}
        <Empty icon={<Icon size={23} />} title="Ready to start"
          description="Start the simulated interview when you are ready."
          action={<Submit pending={start.isPending} onClick={() => start.mutate()}><CirclePlay size={17} />Start session</Submit>} />
      </>}
      {active && <>
        {interview.mode === "chat" ? <ChatSimulation /> : <MediaSimulation interview={interview} name={user.name} />}
        <div className="session-footer">
          <Confirm title="End simulated session?" description="The interview will be marked as completed."
            label="End session" dangerous error={complete.error} pending={complete.isPending}
            onConfirm={() => complete.mutateAsync()}
            trigger={<Button variant="danger"><PhoneOff size={17} />End session</Button>} />
        </div>
      </>}
      {terminal && <Empty icon={<Icon size={22} />} title={interview.status === "completed" ? "Session completed" : "Interview cancelled"}
        description="Return to Interviews to see the current schedule."
        action={<Button variant="outline" asChild><Link href="/hr/interviews">Back to interviews</Link></Button>} />}
    </div>
  </Panel>;
}

export function InterviewRoom({ id }: { id: number }) {
  const interview = useInterview(id);
  return <>
    <Link className="back-link" href="/hr/interviews"><ArrowLeft size={15} />Back to interviews</Link>
    <PageHeading title={interview.data?.candidate_name ?? "Interview room"}
      description={interview.data ? interview.data.job_title + " · Simulated interview" : "Simulated interview"} />
    {interview.isPending && <Panel><Skeleton label="Loading interview" /></Panel>}
    {interview.error && <ErrorNotice error={interview.error} retry={() => void interview.refetch()} background={!!interview.data} />}
    {interview.data && <>
      <p className="room-time"><Time value={interview.data.starts_at} /> · {interview.data.duration_minutes} minutes</p>
      <SessionPanel interview={interview.data} />
      {interview.data.status === "completed" && <Panel title="Interview feedback" action={<InterviewFeedback interview={interview.data} />}>
        <div className="panel-body"><p className="task-description">{interview.data.feedback ?? "No feedback recorded yet."}</p></div>
      </Panel>}
    </>}
  </>;
}
