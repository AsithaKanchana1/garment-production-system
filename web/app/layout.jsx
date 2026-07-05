import '../styles/globals.css'

export const metadata = {
  title: 'Garment Production System',
  description: 'Garment factory production logging and management dashboard',
}

export default function RootLayout({ children }){
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-950 text-slate-100 antialiased">{children}</body>
    </html>
  )
}
