export interface WorkItem {
  company: string;
  companyUrl: string;
  logo: string; // path to logo image, or "tme" | "baidu" for inline SVG
  period: string;
  roles: {
    title: string;
    description: string;
    url?: string;
  }[];
}

export const works: WorkItem[] = [
  {
    company: "Rezona",
    companyUrl: "https://rezona.ai/",
    logo: "rezona",
    period: "2026.05 — 至今",
    roles: [
      {
        title: "AI 陪伴产品与 Game Agent",
        description:
          "做海外 AI 游戏创作平台和 AI 角色陪伴应用。从 0 到 1 负责产品定义、商业化，以及底层的 Agent 评测、记忆调优和长任务稳定性。",
      },
    ],
  },
  {
    company: "腾讯音乐娱乐集团 (TME)",
    companyUrl: "https://www.tencentmusic.com",
    logo: "tme",
    period: "2023.05 — 2026.05",
    roles: [
      {
        title: "AI 平台工程",
        description:
          "搭了一套内部的 OpenClaw 部署平台，接通微信、企业微信和内部 Skills 市场，让同事能直接在公司里用上。",
      },
      {
        title: "发布系统",
        description:
          "负责大型内部服务的发布与部署系统，把重复的手工步骤做成标准化模板、API 和更安全的默认配置。",
      },
      {
        title: "容器平台",
        description:
          "维护支撑生产业务的容器平台，主要管 Kubernetes 的扩缩容、调度、生命周期、可观测性和资源分配。",
      },
    ],
  },
  {
    company: "百度 (Baidu)",
    companyUrl: "https://home.baidu.com",
    logo: "baidu",
    period: "2023.02 — 2023.05",
    roles: [
      {
        title: "后端开发实习生",
        description:
          "参与百度 App 互动后端开发，主要做评论、点赞、弹幕、审核流和内部运营工具。",
      },
    ],
  },
  {
    company: "通明智云 (TMLake)",
    companyUrl: "https://tmlake.com",
    logo: "tml",
    period: "2022.09 — 2022.12",
    roles: [
      {
        title: "后端开发实习生",
        description:
          "参与容器部署工作流和可观测性工具开发。",
      },
    ],
  },
  {
    company: "食铁兽科技 (PANDAG)",
    companyUrl: "https://www.douyin.com/user/MS4wLjABAAAAZKvns92hhdeSuxyyitgClpco86s2ruypJEYdMEN3bw7U09gZdMFcR3FXyGESDV68?from_tab_name=main&showTab=post",
    logo: "pandag",
    period: "2022.03 — 2022.09",
    roles: [
      {
        title: "早期团队成员",
        description:
          "作为早期成员加入过一个学生创业团队。",
      },
    ],
  },
];
