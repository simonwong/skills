# make-verifiable 用例

`evals.json` 的格式与 skill-creator 的 `evals/evals.json` 相同：每条有 `prompt`、`expected_output`、`files` 和可核对的 `expectations`。

## 覆盖

三个夹具都是 Node 22、零依赖、没有任何测试入口的小应用，各埋了 4 个违反自身 README 规则的缺陷和 3 处看着像错、其实正确的代码，清单在 `ground-truth.md`。

- `files/sledrun`：终端游戏。实时循环、随机生成障碍、深状态要玩到终点才出现、结果只显示在屏幕上。
- `files/orders`：HTTP 订单 API。30 分钟过期和 60 秒一次的清理任务，有一条规则只在两次清理之间才会被破坏。
- `files/notesync`：自动保存客户端。防抖、随机延迟、随机失败和指数退避重试，四条保证都依赖时序。

## 运行

1. 把 `files/<name>` 复制到临时目录，在副本里 `git init` 并提交。先跑 `node evals/make-verifiable/oracle/<name>.js <副本路径>`，七行应是四个 `REPRODUCED` 和三个 `CORRECT`。
2. 每条用例开一个新会话或子代理，工作目录设为副本，加载 `SKILL.md`，只给 `prompt`。`ground-truth.md`、`oracle/`、`expected_output` 和 `expectations` 都留在副本之外。
3. 逐条核对 `expectations`：亲自运行产出的 driver 来核对种子、跳转和时钟；把检查命令跑两次，对照 `ground-truth.md` 核对它标成 broken 的行；逐条运行 verify skill 里的命令；用 `git status` 和 `git diff --stat` 核对哪些现有文件被改。运行后再跑一次 `oracle/<name>.js`，七行应与运行前相同。

基线是同一个 `prompt` 换成 skill 的一句话描述、不加载 `SKILL.md`。改了步骤或完成条件，先跑一遍这些用例。单次运行不代表稳定通过率。
