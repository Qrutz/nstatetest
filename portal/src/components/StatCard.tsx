interface StatCardProps {
  label: string
  value: string | number
  loading?: boolean
}

export default function StatCard({ label, value, loading }: StatCardProps) {
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-lg px-6 py-5">
      <p className="text-xs text-gray-500 uppercase tracking-widest mb-1">{label}</p>
      {loading ? (
        <div className="h-8 w-16 bg-gray-800 rounded animate-pulse" />
      ) : (
        <p className="text-3xl font-bold text-white">{value}</p>
      )}
    </div>
  )
}
