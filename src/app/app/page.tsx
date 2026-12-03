import { redirect } from "next/navigation";
import { isDemoMode } from "@/features/demo/mode";
import { requireWorkspace } from "@/features/workspace/queries";

export default async function AppPage() {
  if (!isDemoMode) {
    const { store, business, member } = await requireWorkspace();
    if (member.role === "EMPLOYEE") {
      const shift = (await store.openShifts(business.id)).find(item => item.employee_member_id === member.id);
      redirect(shift ? `/app/shifts/${shift.id}` : "/app/shifts");
    }
  }
  redirect("/app/dashboard");
}
