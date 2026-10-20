import type { Annotation, ElementContext, Issue, TextEdit } from "./types";

export interface AiPromptOptions {
  projectName?: string;
  websiteUrl?: string;
  versionTitle?: string;
  textEdits?: TextEdit[];
  annotations?: Annotation[];
}

function matchIssueTextEdits(
  issue: Issue,
  textEdits: TextEdit[],
  selector?: string,
  ctx?: ElementContext
): TextEdit[] {
  const pageEdits = textEdits.filter((e) => (e.page_path || "/") === (issue.pagePath || "/"));
  if (pageEdits.length === 0) return [];

  const direct = pageEdits.filter((e) => {
    if (selector && e.selector && (e.selector === selector || e.selector.includes(selector) || selector.includes(e.selector))) {
      return true;
    }
    if (ctx?.text) {
      const t = ctx.text.trim();
      if (t && (e.before_text.trim() === t || e.after_text.trim() === t)) return true;
    }
    return false;
  });

  if (direct.length > 0) return direct;
  return issue.category === "text" || issue.category === "content" ? pageEdits : [];
}

/**
 * Generates a clean, concise, and complete prompt for AI coding agents.
 */
export function buildIssueAiPrompt(issue: Issue, options: AiPromptOptions = {}): string {
  const lines: string[] = [];
  const ctx = issue.elementContext || issue.clientDeviceInfo?.elementContext;
  const selector = issue.elementSelector || issue.clientDeviceInfo?.elementSelector || ctx?.selector;
  const route = issue.pagePath || "/";
  const viewport = issue.anchor?.viewportWidth ? `${issue.anchor.viewportWidth}px` : issue.clientDeviceInfo?.viewport;

  // 1. Header & Core Request
  lines.push(`## Task ${issue.code} (${issue.category.toUpperCase()} · ${issue.priority.toUpperCase()})`);
  lines.push(`- **Page:** \`${route}\`${viewport ? ` (Viewport: \`${viewport}\`)` : ""}`);
  lines.push(`- **Request:** ${issue.title.trim()}`);

  if (issue.description && issue.description.trim() !== issue.title.trim()) {
    lines.push(`- **Details:** ${issue.description.trim()}`);
  }
  if (issue.devNotes?.trim()) {
    lines.push(`- **Dev Note:** ${issue.devNotes.trim()}`);
  }

  // 2. Thread Replies & Attachments (only when present)
  if (issue.comments?.length) {
    const replies = issue.comments.filter(
      (c) => c.body?.trim() && c.body.trim() !== issue.title.trim()
    );
    if (replies.length > 0) {
      lines.push(`- **Comments:**`);
      for (const r of replies) {
        lines.push(`  - ${r.author}: "${r.body.trim()}"`);
      }
    }
    const attachments = issue.comments.flatMap((c) => c.attachments || []).filter((a) => a.url);
    if (attachments.length > 0) {
      lines.push(`- **Attachments:** ${attachments.map((a) => `[${a.name}](${a.url})`).join(", ")}`);
    }
  }

  // 3. Proposed Copy Edits (if any)
  if (options.textEdits?.length) {
    const edits = matchIssueTextEdits(issue, options.textEdits, selector, ctx);
    for (const edit of edits) {
      lines.push(`- **Text Edit:** \`${JSON.stringify(edit.before_text)}\` → \`${JSON.stringify(edit.after_text)}\``);
    }
  }

  // 4. Target Element or Page Location
  if (ctx) {
    const dynamicNote =
      ctx.isDynamic || ctx.dynamicParentLabel
        ? ` *(inside dynamic menu/overlay${ctx.dynamicParentLabel ? ` "${ctx.dynamicParentLabel}"` : ""})*`
        : "";
    lines.push("");
    lines.push("### Target Element");
    lines.push(`- **Element:** \`<${ctx.tagName}>\` — ${ctx.label}${dynamicNote}`);
    if (ctx.text) {
      lines.push(`- **Current Text:** \`${JSON.stringify(ctx.text)}\``);
    }
    if (ctx.breadcrumb) {
      lines.push(`- **DOM Path:** \`${ctx.breadcrumb}\``);
    }
    lines.push(
      `- **Selector:** \`${ctx.selector}\`${
        ctx.containerSelector && ctx.containerSelector !== ctx.selector
          ? ` (Container: \`${ctx.containerSelector}\`)`
          : ""
      }`
    );

    if (ctx.attributes) {
      const attrs = [
        ctx.attributes.id && `id="${ctx.attributes.id}"`,
        ctx.attributes.dataTestId && `data-testid="${ctx.attributes.dataTestId}"`,
        ctx.attributes.href && `href="${ctx.attributes.href}"`,
        ctx.attributes.src && `src="${ctx.attributes.src}"`,
        ctx.attributes.ariaLabel && `aria-label="${ctx.attributes.ariaLabel}"`,
        ctx.attributes.className && `class="${ctx.attributes.className}"`,
      ].filter(Boolean);
      if (attrs.length > 0) {
        lines.push(`- **Attributes:** ${attrs.map((a) => `\`${a}\``).join(", ")}`);
      }
    }

    if (ctx.computedStyles) {
      const s = ctx.computedStyles;
      const styles = [
        s.dimensions,
        s.fontSize && `font: ${s.fontSize}${s.fontWeight ? `/${s.fontWeight}` : ""}`,
        s.color && `color: ${s.color}`,
        s.backgroundColor && s.backgroundColor !== "rgba(0, 0, 0, 0)" && `bg: ${s.backgroundColor}`,
      ].filter(Boolean);
      if (styles.length > 0) {
        lines.push(`- **Styles:** ${styles.map((st) => `\`${st}\``).join(", ")}`);
      }
    }

    if (ctx.htmlSnippet) {
      lines.push(`- **HTML:** \`${ctx.htmlSnippet}\``);
    }
  } else if (selector) {
    lines.push(`- **Selector:** \`${selector}\``);
  } else if (issue.area || issue.anchor) {
    const locParts: string[] = [];
    if (issue.anchorLabel) locParts.push(`Section "${issue.anchorLabel}"`);
    if (issue.area) {
      locParts.push(
        `${(issue.area.kind || "region").toUpperCase()} (${Math.round(issue.area.w)}x${Math.round(issue.area.h)}px at x=${Math.round(issue.area.x)}, y=${Math.round(issue.area.y)})`
      );
    } else if (issue.anchor) {
      locParts.push(`Pin at (${Math.round(issue.anchor.x)}px, ${Math.round(issue.anchor.y)}px)`);
    }
    if (locParts.length > 0) {
      lines.push(`- **Location:** ${locParts.join(" · ")}`);
    }
  }

  return lines.join("\n");
}

/**
 * Generates a combined multi-task prompt for a batch of selected feedback issues.
 */
export function buildBatchAiPrompt(issues: Issue[], options: AiPromptOptions = {}): string {
  if (issues.length === 0) return "";
  if (issues.length === 1) return buildIssueAiPrompt(issues[0], options);

  const lines: string[] = [];
  lines.push(
    `Please implement the following ${issues.length} UI feedback tasks${
      options.projectName ? ` for **${options.projectName}**` : ""
    }:`
  );
  lines.push("");

  issues.forEach((issue, idx) => {
    if (idx > 0) {
      lines.push("");
      lines.push("---");
      lines.push("");
    }
    lines.push(buildIssueAiPrompt(issue, options));
  });

  return lines.join("\n");
}
