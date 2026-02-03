vi.mock("@/env", () => ({}));

import { describe, expect, it, vi } from "vitest";

describe.sequential("Rednote search tools test", () => {
    it("getRedNoteSearchData should return JSON content", async () => {
        const keywords = "情人节礼物推荐";

        const fileResponse = await fetch(
            `${process.env.MEDIA_CRAWLER_API}/api/data/files?platform=xhs&file_type=json`,
            {
                method: "GET",
                headers: {
                    "Content-Type": "application/json",
                },
            },
        );

        const fileResponseJson = await fileResponse.json() as {
            files: {
                path: string;
                modified_at: number;
            }[];
        };

        const latestFileInfo =
            (fileResponseJson.files.sort((a, b) =>
                b.modified_at - a.modified_at
            ))[0];

        const fileContentResponse = await fetch(
            `${process.env.MEDIA_CRAWLER_API}/api/data/files/${
                latestFileInfo.path.replaceAll(/\\/g, "/")
            }?limit=10000`,
            {
                method: "GET",
            },
        );

        const fileContentResponseJson = await fileContentResponse.json() as {
            data: {
                source_keyword: string;
            }[];
        };

        const filtered = fileContentResponseJson.data.filter((a) =>
            a.source_keyword === keywords
        );

        expect(filtered.length).toBeGreaterThan(0);
    });
});
