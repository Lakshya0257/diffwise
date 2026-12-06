import type { Page } from "postgres-lib";
import { workerConfig } from "@/config";
import { checkService } from "@/services/check.service";
import { pageService } from "@/services/page.service";
import { PollLoop } from "./poll-loop";

export const createCheckWorker = (): PollLoop<Page> =>
  new PollLoop<Page>({
    name: "checks",
    concurrency: workerConfig.checks.concurrency,
    pollIntervalMs: workerConfig.checks.pollIntervalMs,
    claim: (limit) => pageService().claimDuePages(limit, workerConfig.checks.leaseSec),
    handle: (page) => checkService().run(page),
    describe: (page) => ({ pageId: page.id, url: page.url }),
  });
