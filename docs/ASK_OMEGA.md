# AskΩ document chat

AskΩ keeps the selected worklist records in view while you ask questions. [Connect to Stack](../README.md#connect-a-stack-solution) and sign in. Look for **Ω** in the lower right. The launcher requires `ask.use`. The default Stack setup grants it to operators. The standalone Vite demo has no authenticated chat service.

![AskΩ with two selected worklist records, an expanded source and filename suggestions](images/ask-omega.png)

## Ask about a selection

1. Check **Intake confirmation** and **File transfer** in **Worklist**. Choose **Ω**. The chips show what will accompany the next question.
2. Choose an agent before the first question. **Document reader** searches local excerpts. Other agents can use a retrieval service, language model and approved tools. Review the selected agent and sources before sending.
3. Ask `Which records mention a review?` and press Enter. Choose a numbered footnote to inspect its document, locator or excerpt. Check the original document before relying on a claim.
4. Type `@review` in the next question. Choose a file by name. A worklist choice also checks that row. Removing the chip clears that selection. A static source outside the worklist attaches to the conversation. Pinned sources remain in effect independently of the selected rows.
5. Use **New chat** to switch agents or start with a clean transcript. The worklist selection stays in place. **Chat history** reopens previous questions, answers, references and the IDs used for each turn. Opening a thread leaves the live worklist selection alone.

Each question uses the current selection, attached files, required agent documents and any extra pins. The server combines duplicate IDs. Earlier turns may inform the answer, even when you have since changed the selection. Start a new chat to leave prior messages out of context.

## Keyboard and window controls

| Action | Control |
| --- | --- |
| Send or add a line | Enter sends. Shift+Enter adds a line. |
| Add a document | Type `@` at a word boundary or choose **Document**. Use ↑ and ↓ to highlight matches. Enter or Tab selects. Escape dismisses suggestions. |
| Recall a question | Use ↑ to move from the most recent question toward older ones. ↓ returns toward your draft. Within a multiline draft the arrows first move between lines. |
| Move the launcher | Drag **Ω** or focus it and use the arrow keys. Home returns to the saved corner. A custom position stays on this device. |
| Change the default | Open **AskΩ settings**, choose **Default corner** and save. The corner follows the account. |
| Change the view | **Expand** fills the window. **Restore** brings the dialog back. **Pop out** moves it into a separate window. **Dock** returns it to the workspace. |

Keep the original workspace open while using a pop-out. Both windows share one selection, draft and conversation. If the browser blocks a pop-out, allow it for this site or use **Expand**. Signing out, losing the connection or losing access closes the detached session. Reconnect to reopen a saved conversation.

## Configure an agent

In **AskΩ settings**, choose whether changes apply to the account or just this session. Available controls depend on the current grants and the agent. You can pin sources, append personal guidance to the agent's instructions, or enable and disable approved MCP servers. Required sources and the core system prompt belong to the installation. Saving account defaults replaces session choices for that agent.

The browser keeps the latest 50 successfully sent questions in most-recently-used order for your access scope. Repeating a question moves it to the top and removes its older entry. Clear local recall in settings before leaving a shared device. If browser storage is blocked, recall lasts only in memory.

The Platform stores complete conversations in the gateway's persistent database. Clearing the local list leaves those conversations intact. A thread may disappear when access to a source, tool server or agent is withdrawn. If another window updates the conversation, reopen it from history to continue at the latest revision.

## Installation and development

See the [Stack operator guide](https://github.com/calvinvette/omega-stack/blob/main/deploy/ASK_OMEGA.md) for the local reader, private `ask.json`, service credentials, GraphRAG citation format and multi-server MCP policy. In a Platform checkout the guide is at `omega-stack/deploy/ASK_OMEGA.md`. See also the [API](ENDPOINTS.md), [component flow](CODE_ATLAS.md#from-a-worklist-to-an-answer) and [browser checks](TESTING_PLAN.md).
