import { loadMarkdownConfig } from "./markdown.config.js";
import { MarkdownContentService } from "./markdown.service.js";
import { MarkdownWatcher } from "./markdown.watcher.js";

export const markdownConfig = loadMarkdownConfig();
export const markdownService = new MarkdownContentService(markdownConfig);
export const markdownWatcher = new MarkdownWatcher(markdownConfig, markdownService);
