import ResponsiveWorkspace from '../components/ResponsiveWorkspace'
import { getTodaysProductionLogs } from '../lib/productionLogs'

export default async function Page() {
  const initialLogs = await getTodaysProductionLogs()
  return <ResponsiveWorkspace initialLogs={initialLogs} />
}
