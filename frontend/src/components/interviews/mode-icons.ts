import { MessageSquare, Phone, Video } from "lucide-react";

import type { Mode } from "@/lib/contracts";

export const modeIcons: Record<Mode, typeof Video> = { video: Video, voice: Phone, chat: MessageSquare };
