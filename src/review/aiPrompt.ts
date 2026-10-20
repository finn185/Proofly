import type { ElementContext, Issue, TextEdit } from "./types";

export interface AiPromptOptions {
  projectName?: string;
  websiteUrl?: string;
  textEdits?: TextEdit[];
}

function formatElementContextSection(ctx: ElementContext): string[] {
  const lines: string[] = [];
  lines.push("### Target DOM Element Context");
  lines.push(`- **Element:** \`<${ctx.tagName}>\` — ${ctx.label}`);
  if (ctx.text) {
    lines.push(`- **Current Visible Text:** \`${JSON.stringify(ctx.text)}\``);
  }
  if (ctx.breadcrumb) {
    lines.push(`- **DOM Hierarchy / Breadcrumb:** \`${ctx.breadcrumb}\``);
  }
  if (ctx.isDynamic || ctx.dynamicParentLabel) {
    lines.push(
      `- **Dynamic UI State:** Inside dynamic container/menu${ctx.dynamicParentLabel ? ` \`"${ctx.dynamicParentLabel}"\`` : ""} (may require opening/hovering parent trigger to view in DOM)`
    );
  }
  lines.push(`- **CSS Selector:** \`${ctx.selector}\``);
  if (ctx.containerSelector && ctx.containerSelector !== ctx.selector) {
    lines.push(`- **Parent Container Selector:** \`${ctx.containerSelector}\``);
  }

  if (ctx.attributes) {
    const attrs: string[] = [];
    if (ctx.attributes.id) attrs.push(`id="${ctx.attributes.id}"`);
    if (ctx.attributes.dataTestId) attrs.push(`data-testid="${ctx.attributes.dataTestId}"`);
    if (ctx.attributes.href) attrs.push(`href="${ctx.attributes.href}"`);
    if (ctx.attributes.src) attrs.push(`src="${ctx.attributes.src}"`);
    if (ctx.attributes.ariaLabel) attrs.push(`aria-label="${ctx.attributes.ariaLabel}"`);
    if (ctx.attributes.role) attrs.push(`role="${ctx.attributes.role}"`);
    if (ctx.attributes.alt) attrs.push(`alt="${ctx.attributes.alt}"`);
    if (ctx.attributes.className) attrs.push(`class="${ctx.attributes.className}"`);
    if (attrs.length > 0) {
      lines.push(`- **Key Attributes:** ${attrs.map((a) => `\`${a}\``).join(", ")}`);
    }
  }

  if (ctx.computedStyles) {
    const styles: string[] = [];
    if (ctx.computedStyles.dimensions) styles.push(`size: ${ctx.computedStyles.dimensions}`);
    if (ctx.computedStyles.fontSize) styles.push(`font-size: ${ctx.computedStyles.fontSize}`);
    if (ctx.computedStyles.fontWeight) styles.push(`font-weight: ${ctx.computedStyles.fontWeight}`);
    if (ctx.computedStyles.color) styles.push(`color: ${ctx.computedStyles.color}`);
    if (ctx.computedStyles.backgroundColor && ctx.computedStyles.backgroundColor !== "rgba(0, 0, 0, 0)") {
      styles.push(`background: ${ctx.computedStyles.backgroundColor}`);
    }
    if (ctx.computedStyles.padding && ctx.computedStyles.padding !== "0px") {
      styles.push(`padding: ${ctx.computedStyles.padding}`);
    }
    if (ctx.computedStyles.borderRadius && ctx.computedStyles.borderRadius !== "0px") {
      styles.push(`border-radius: ${ctx.computedStyles.borderRadius}`);
    }
    if (styles.length > 0) {
      lines.push(`- **Current Computed Styles:** ${styles.map((s) => `\`${s}\``).join(", ")}`);
    }
  }

  if (ctx.htmlSnippet) {
    lines.push("- **HTML Snippet:**");
    lines.push("  ```html");
    lines.push(`  ${ctx.htmlSnippet}`);
    lines.push("  ```");
  }

  return lines;
}

/**
 * Generates a structured, high-signal prompt for AI coding agents (Cursor, Claude Code, Windsurf, Bolt, Copilot)
 * combining client feedback, discussion replies, and exact DOM element context.
 */
export function buildIssueAiPrompt(issue: Issue, options: AiPromptOptions = {}): string {
  const lines: string[] = [];
  const ctx = issue.elementContext || issue.clientDeviceInfo?.elementContext;
  const selector = issue.elementSelector || issue.clientDeviceInfo?.elementSelector || ctx?.selector;

  lines.push(`## UI Change Request — Feedback ${issue.code}`);
  lines.push("");
  lines.push("### Context");
  if (options.projectName) {
    lines.push(`- **Project:** ${options.projectName}${options.websiteUrl ? ` (${options.websiteUrl})` : ""}`);
  }
  lines.push(`- **Page Route:** \`${issue.pagePath || "/"}\``);
  lines.push(`- **Priority:** ${issue.priority.toUpperCase()} | **Category:** ${issue.category} | **Status:** ${issue.status}`);
  if (issue.anchor?.viewportWidth) {
    lines.push(`- **Reviewed Viewport Width:** \`${issue.anchor.viewportWidth}px\``);
  }

  lines.push("");
  lines.push("### Client Feedback & Requirements");
  lines.push(`> ${issue.title.replace(/\n/g, "\n> ")}`);
  if (issue.description && issue.description.trim() !== issue.title.trim()) {
    lines.push("");
    lines.push(`**Additional Details:** ${issue.description.trim()}`);
  }

  if (issue.comments && issue.comments.length > 0) {
    const meaningfulReplies = issue.comments.filter(
      (c) => c.body && c.body.trim() && c.body.trim() !== issue.title.trim()
    );
    if (meaningfulReplies.length > 0) {
      lines.push("");
      lines.push("**Thread Discussion / Clarifications:**");
      for (const reply of meaningfulReplies) {
        lines.push(`- **${reply.author}** (${reply.authorRole}): "${reply.body.trim()}"`);
      }
    }

    const attachments = issue.comments.flatMap((c) => c.attachments || []).filter((a) => a.url);
    if (attachments.length > 0) {
      lines.push("");
      lines.push("**Attached Visual References:**");
      for (const att of attachments) {
        lines.push(`- [${att.name}](${att.url})`);
      }
    }
  }

  if (ctx) {
    lines.push("");
    lines.push(...formatElementContextSection(ctx));
  } else if (selector) {
    lines.push("");
    lines.push("### Target Element");
    lines.push(`- **CSS Selector:** \`${selector}\``);
  }

  if (options.textEdits && options.textEdits.length > 0) {
    const matchingEdits = options.textEdits.filter(
      (e) =>
        e.page_path === issue.pagePath &&
        (selector ? e.selector === selector : false)
    );
    if (matchingEdits.length > 0) {
      lines.push("");
      lines.push("### Proposed Copy Edit");
      for (const edit of matchingEdits) {
        lines.push(`- **Before:** \`${JSON.stringify(edit.before_text)}\``);
        lines.push(`- **After:** \`${JSON.stringify(edit.after_text)}\``);
      }
    }
  }

  lines.push("");
  lines.push("### Instructions for AI Coding Agent");
  if (ctx) {
    const searchHints: string[] = [];
    if (ctx.text) searchHints.push(`text \`${JSON.stringify(ctx.text.slice(0, 60))}\``);
    if (ctx.attributes?.dataTestId) searchHints.push(`\`data-testid="${ctx.attributes.dataTestId}"\``);
    if (ctx.attributes?.id) searchHints.push(`\`id="${ctx.attributes.id}"\``);
    if (ctx.attributes?.href) searchHints.push(`\`href="${ctx.attributes.href}"\``);
    if (ctx.dynamicParentLabel) searchHints.push(`parent section/menu \`"${ctx.dynamicParentLabel}"\``);
    if (ctx.attributes?.className) {
      const firstClasses = ctx.attributes.className.split(/\s+/).slice(0, 3).join(" ");
      if (firstClasses) searchHints.push(`classes \`"${firstClasses}"\``);
    }
    lines.push(
      `1. Locate the component rendering the \`<${ctx.tagName}>\` element on route \`${issue.pagePath || "/"}\`${
        searchHints.length > 0 ? ` (search for ${searchHints.join(", ")})` : ""
      }.`
    );
    lines.push("2. Apply the client's requested changes accurately while preserving surrounding layout and responsiveness.");
  } else {
    lines.push(`1. Locate the relevant section or component on route \`${issue.pagePath || "/"}\`.`);
    lines.push("2. Implement the client's requested feedback above.");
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
  lines.push(`# Batch UI Change Requests (${issues.length} Tasks)`);
  if (options.projectName) {
    lines.push(`**Project:** ${options.projectName}${options.websiteUrl ? ` (${options.websiteUrl})` : ""}`);
  }
  lines.push(
    "Please review and implement each of the following client feedback items in the codebase:"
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
