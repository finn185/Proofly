import { type ReactNode, useMemo } from "react";
import { PARTICIPANTS } from "./mockData";
import type { Issue, Participant } from "./types";
import type { ProjectMember } from "@/workspace/store";

export interface MentionUser {
  id: string;
  name: string;
  email?: string;
  role?: string;
  avatar?: string;
  color?: string;
  online?: boolean;
}

export function buildMentionUsers(options: {
  participants?: Participant[];
  members?: ProjectMember[];
  issues?: Issue[];
}): MentionUser[] {
  const byKey = new Map<string, MentionUser>();

  const add = (user: MentionUser) => {
    const cleanName = user.name?.trim();
    if (!cleanName) return;
    const key = cleanName.toLowerCase();
    const existing = byKey.get(key);
    if (!existing) {
      const mock = PARTICIPANTS.find((p) => p.name.toLowerCase() === key);
      byKey.set(key, {
        ...user,
        name: cleanName,
        avatar: user.avatar || mock?.avatar,
        color: user.color || mock?.color || "#087BFF",
        role: user.role || mock?.role,
      });
    } else {
      byKey.set(key, {
        ...existing,
        email: existing.email || user.email,
        role: existing.role || user.role,
        avatar: existing.avatar || user.avatar,
        color: existing.color || user.color,
        online: existing.online || user.online,
      });
    }
  };

  for (const p of options.participants || []) {
    add({
      id: p.id,
      name: p.name,
      email: p.email,
      role: p.role,
      avatar: p.avatar,
      color: p.color,
      online: p.online,
    });
  }

  for (const m of options.members || []) {
    add({
      id: m.userId || m.id,
      name: m.name,
      email: m.email,
      role: m.role,
      color: m.avatarColor,
    });
  }

  for (const issue of options.issues || []) {
    if (issue.author) {
      add({ id: `author-${issue.author}`, name: issue.author });
    }
    for (const c of issue.comments || []) {
      if (c.author) {
        add({ id: `comment-${c.author}`, name: c.author, role: c.authorRole });
      }
    }
  }

  for (const p of PARTICIPANTS) {
    add({
      id: p.id,
      name: p.name,
      role: p.role,
      avatar: p.avatar,
      color: p.color,
      online: p.online,
    });
  }

  return Array.from(byKey.values());
}

export interface ActiveMentionQuery {
  query: string;
  start: number;
  end: number;
}

export function detectActiveMention(text: string, caretIndex: number): ActiveMentionQuery | null {
  const before = text.slice(0, caretIndex);
  const match = /(?:^|\s)@([^\s@]{0,28})$/.exec(before);
  if (!match) return null;
  const query = match[1];
  const start = caretIndex - query.length - 1;
  return {
    query,
    start,
    end: caretIndex,
  };
}

export function applyMentionReplacement(
  text: string,
  mention: ActiveMentionQuery,
  name: string
): { nextText: string; nextCaret: number } {
  const inserted = `@${name} `;
  const nextText = text.slice(0, mention.start) + inserted + text.slice(mention.end);
  return {
    nextText,
    nextCaret: mention.start + inserted.length,
  };
}

export function renderRichTextWithMentions(
  text: string | undefined | null,
  knownNames?: string[]
): ReactNode {
  if (!text) return null;
  const sortedNames = (knownNames || [])
    .map((n) => n.trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);

  // Match either known multi-word @Full Name or single-token @handle
  const escapedKnown = sortedNames.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const pattern = escapedKnown.length
    ? new RegExp(`(@(?:${escapedKnown.join("|")}|[A-Za-z0-9_À-ỹ.-]+))`, "gi")
    : /(@[A-Za-z0-9_À-ỹ.-]+)/g;

  const parts = text.split(pattern);
  return parts.map((part, idx) => {
    if (part.startsWith("@") && part.length > 1) {
      return (
        <span
          key={idx}
          className="inline-flex items-center px-1.5 py-0.5 mx-0.5 rounded-md bg-blue-50 text-[#087BFF] font-semibold text-[0.95em] border border-blue-200/70 leading-tight"
        >
          {part}
        </span>
      );
    }
    return part;
  });
}

export function useMentionNames(users: MentionUser[]): string[] {
  return useMemo(() => users.map((u) => u.name), [users]);
}
