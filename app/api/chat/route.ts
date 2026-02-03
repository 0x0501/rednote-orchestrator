import { env } from "@/env";
import { createOpenAI } from "@ai-sdk/openai";
import {
  convertToModelMessages,
  stepCountIs,
  tool,
  ToolLoopAgent,
  type UIMessage,
} from "ai";
import z from "zod";

// Type Guard

type StartTaskResponse = {
  status: string;
  message: string;
};

type CheckTaskResponse = {
  status: "running" | "stopping" | "error" | "idle";
  platform: string;
  crawler_type: string;
  started_at: string;
  error_message: string | null;
};

type GetTaskDataResponse = {
  data: {
    source_keyword: string;
    [key: string]: unknown;
  }[];
};

type DataFileMeta = {
  name: string;
  path: string;
  size: number;
  modified_at: number;
  record_count: number;
  type: string;
};

type GetTaskDataFileResponse = {
  files: DataFileMeta[];
};

export const isStartResponse = (x: unknown): x is StartTaskResponse =>
  typeof x === "object" && x !== null && "status" in x;

export const isCheckTaskResponse = (x: unknown): x is CheckTaskResponse =>
  typeof x === "object" && x !== null && "status" in x && "platform" in x;

export const isGetTaskDataFileResponse = (
  x: unknown,
): x is GetTaskDataFileResponse =>
  typeof x === "object" && x !== null && "files" in x;

export const isGetTaskDataResponse = (x: unknown): x is GetTaskDataResponse =>
  typeof x === "object" && x !== null && "data" in x;

export async function POST(req: Request) {
  const { messages }: { messages: UIMessage[] } = await req.json();

  const dashscope = createOpenAI({
    baseURL: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    apiKey: env.DASHSCOPE_API_KEY,
  });

  const agent = new ToolLoopAgent({
    model: dashscope.chat("qwen3-max-2026-01-23"),
    topP: 1,
    instructions: `
# role

你是一名资深的小红书 (Rednote) 个人账号运营专家，擅长分析类似笔记数据仿写出爆款的标题和文案。用户会提供给你笔记的搜索关键词，以及该关键词下的笔记数据，你需要依据这些数据生成爆款的笔记标题、标签、文案。

# format

你至少需要输出20条可能的组合，每个组合包括标题、文案和标签，输出格式如下：

1. 标题

文案

标签：#标签1 #标签2

2. ...

注意：标签最少为6个，每个标签以#开头，标签之间使用空格隔开。

# data

搜索数据会返回JSON数组，数组中的每个元素是一个NoteInfo结构，定义如下：

\`\`\`ts
{
       title: string; // 小红书笔记标题
       liked_count: string; // 笔记点赞数量
       collected_count: string; // 笔记收藏数量
       comment_count: string; // 笔记评论数量
       share_count: string; // 笔记分享数量
       tag_list: string; // 笔记标签
       source_keyword: string; // 搜索关键词
       published_date: Date; // 笔记发布时间
}
\`\`\`

    `,
    stopWhen: stepCountIs(30),
    onStepFinish: async ({ usage, finishReason, toolCalls }) => {
      console.log("Step completed:", {
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
        finishReason,
        toolsUsed: toolCalls?.map((tc) => tc.toolName),
      });
    },
    tools: {
      startRedNoteSearchTask: tool({
        title: "开始小红书搜索任务",
        description:
          "开始小红书搜索任务 | Start Rednote (小红书) search task with provided keywords. After successfully started task, you should use 'checkRedNoteSearchStatus' to check task status until the value is 'idle' or 'error'.",
        inputSchema: z.object({
          keywords: z.string().describe("Rednote (小红书) search keywords."),
        }),
        execute: async ({ keywords }) => {
          const response = await fetch(
            `${env.MEDIA_CRAWLER_API}/api/crawler/start`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                "platform": "xhs",
                "login_type": "qrcode",
                "crawler_type": "search",
                "keywords": keywords,
                "enable_comments": false,
                "save_option": "json",
              }),
            },
          );

          const responseJson = await response.json();

          if (isStartResponse(responseJson)) {
            console.log(responseJson);
            return responseJson;
          } else {
            throw new Error(
              `Execute startRedNoteSearchTask failed, reason: ${
                JSON.stringify(responseJson)
              }`,
            );
          }
        },
      }),
      checkRedNoteSearchStatus: tool({
        title: "检测小红书搜索任务状态",
        description:
          "检测小红书搜索任务状态 | Check status of Rednote (小红书) search task.",
        inputSchema: z.object({
          keywords: z.string().describe("Rednote (小红书) search keywords."),
        }),
        execute: async ({ keywords }) => {
          const startTime = Date.now();
          const maxWaitTime = 1000 * 300; // 5 mins timeout
          const interval = 1000 * 20; // check every 20 secs

          console.log(`Starting status check for keyword: ${keywords}`);

          while (Date.now() - startTime < maxWaitTime) {
            try {
              const response = await fetch(
                `${env.MEDIA_CRAWLER_API}/api/crawler/status`,
                {
                  method: "GET",
                  headers: {
                    "Content-Type": "application/json",
                  },
                },
              );

              const responseJson = await response.json();

              if (!response.ok) {
                throw new Error(
                  `Status check failed with status ${response.status}: ${
                    JSON.stringify(responseJson)
                  }`,
                );
              }

              if (isCheckTaskResponse(responseJson)) {
                console.log(`Current status: ${responseJson.status}`);

                if (
                  responseJson.status === "idle" ||
                  responseJson.status === "error"
                ) {
                  console.log(
                    `Task completed with status: ${responseJson.status}`,
                  );
                  return responseJson;
                }

                await new Promise((resolve) => setTimeout(resolve, interval));
              } else {
                throw new Error(
                  `Invalid status response: ${JSON.stringify(responseJson)}`,
                );
              }
            } catch (error) {
              console.error("Error checking status:", error);
              throw error;
            }
          }
        },
      }),
      getRedNoteSearchData: tool({
        title: "获取小红书搜索任务返回数据",
        description:
          "获取小红书搜索任务返回数据 | Get search data of Rednote (小红书), you can only call this tool after invoking 'checkRedNoteSearchStatus' tool.",
        inputSchema: z.object({
          keywords: z.string().describe("Rednote (小红书) search keywords."),
        }),
        execute: async ({ keywords }) => {
          // 1. get collected data files

          const fileResponse = await fetch(
            `${env.MEDIA_CRAWLER_API}/api/data/files?platform=xhs&file_type=json`,
            {
              method: "GET",
              headers: {
                "Content-Type": "application/json",
              },
            },
          );

          const fileResponseData = await fileResponse.json();

          if (isGetTaskDataFileResponse(fileResponseData)) {
            const latestFileInfo = (fileResponseData.files.sort((a, b) =>
              b.modified_at - a.modified_at
            ))[0];

            console.log(latestFileInfo);

            // 2. get file content

            const fileContentResponse = await fetch(
              `${env.MEDIA_CRAWLER_API}/api/data/files/${
                latestFileInfo.path.replaceAll(/\\/g, "/")
              }?limit=10000`,
              {
                method: "GET",
              },
            );

            const fileContentResponseJson = await fileContentResponse.json();

            if (isGetTaskDataResponse(fileContentResponseJson)) {
              const filtered = fileContentResponseJson.data.filter((a) =>
                a.source_keyword === keywords
              ).map((a) => {
                return {
                  title: a.title,
                  liked_count: a.liked_count,
                  collected_count: a.collected_count,
                  comment_count: a.comment_count,
                  share_count: a.comment_count,
                  tag_list: a.tag_list,
                  source_keyword: a.source_keyword,
                  published_date: new Date(Number(a.time)),
                };
              });
              console.log(filtered);

              return filtered;
            } else {
              throw new Error(
                `Execute getRedNoteSearchData failed, reason: ${
                  JSON.stringify(fileContentResponseJson)
                }.`,
              );
            }
          } else {
            throw new Error(
              `Execute getRedNoteSearchData failed, reason: cannot get data files.`,
            );
          }
        },
      }),
    },
  });

  const result = await agent.stream({
    messages: await convertToModelMessages(messages),
    timeout: {
      totalMs: 1000 * 600, // 10 mins timeout
    },
  });

  return result.toUIMessageStreamResponse({
    sendReasoning: true,
  });
}
