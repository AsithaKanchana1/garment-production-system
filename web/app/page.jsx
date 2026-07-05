import ResponsiveWorkspace from '../components/ResponsiveWorkspace'
import { getCurrentMonthProductionLogs } from '../lib/productionLogs'

export default async function Page() {
  const initialLogs = await getCurrentMonthProductionLogs()
  return <ResponsiveWorkspace initialLogs={initialLogs} />
}
