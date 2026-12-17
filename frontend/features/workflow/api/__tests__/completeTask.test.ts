import { describe, expect, it, vi } from "vitest"
import api from "@/lib/api"
import { completeTask } from "../workflowApi"

vi.mock("@/lib/api", () => ({ default: { post: vi.fn().mockResolvedValue({ data: {} }) } }))

describe("completeTask", () => {
    // Without it the client's JSON default makes axios serialize the form and drop the files.
    it("sends the evidence as multipart", async () => {
        const file = new File(["x"], "prueba.pdf")
        await completeTask(5, "ok", [{ kind: "upload", file }])

        const [url, body, config] = vi.mocked(api.post).mock.calls[0]
        expect(url).toBe("workflow/tasks/5/complete/")
        expect((body as FormData).get("attachments")).toBeInstanceOf(File)
        expect(config?.headers).toEqual({ "Content-Type": "multipart/form-data" })
    })

    it("sends an empty JSON body when there is nothing to attach", async () => {
        vi.mocked(api.post).mockClear()
        await completeTask(6)

        expect(vi.mocked(api.post).mock.calls[0]).toEqual(["workflow/tasks/6/complete/", {}])
    })
})
