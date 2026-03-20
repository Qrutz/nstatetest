import { useReadContract } from 'wagmi'
import { CONTRACT_ADDRESSES } from '../contracts/addresses'
import LawRegistryArtifact from '../../../artifacts/contracts/LawRegistry.sol/LawRegistry.json'

const lawRegistryABI = LawRegistryArtifact.abi

interface Law {
  id: bigint
  title: string
  contentHash: `0x${string}`
  ipfsCID: string
  passedAt: bigint
  proposalId: bigint
  active: boolean
}

function LawRow({ lawId }: { lawId: bigint }) {
  const { data, isLoading, isError } = useReadContract({
    address: CONTRACT_ADDRESSES.LawRegistry,
    abi: lawRegistryABI,
    functionName: 'getLaw',
    args: [lawId],
  })

  if (isLoading) {
    return <div className="h-20 bg-gray-900 rounded-lg animate-pulse" />
  }

  if (isError || !data) {
    return null
  }

  const law = data as unknown as Law
  const date = new Date(Number(law.passedAt) * 1000).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-lg p-5">
      <div className="flex items-start justify-between gap-3 flex-wrap mb-2">
        <div className="flex items-center gap-3">
          <span className="text-xs text-gray-600 font-mono">#{law.id.toString()}</span>
          <h3 className="text-sm font-semibold text-white">{law.title || <em className="text-gray-500">Untitled</em>}</h3>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
              law.active
                ? 'bg-green-900 text-green-300'
                : 'bg-gray-800 text-gray-500'
            }`}
          >
            {law.active ? 'Active' : 'Repealed'}
          </span>
        </div>
      </div>

      <div className="text-xs text-gray-500 space-y-1">
        <p>
          <span className="text-gray-600">Enacted:</span>{' '}
          <span className="text-gray-300">{date}</span>
        </p>
        {law.ipfsCID && (
          <p>
            <span className="text-gray-600">IPFS CID:</span>{' '}
            <span className="font-mono text-gray-300 break-all">{law.ipfsCID}</span>
          </p>
        )}
        <p>
          <span className="text-gray-600">Proposal ID:</span>{' '}
          <span className="font-mono text-gray-300">
            {law.proposalId.toString().length > 12
              ? `${law.proposalId.toString().slice(0, 8)}...`
              : law.proposalId.toString()}
          </span>
        </p>
      </div>
    </div>
  )
}

export default function Laws() {
  const { data: lawCount, isLoading: countLoading, isError: countError } = useReadContract({
    address: CONTRACT_ADDRESSES.LawRegistry,
    abi: lawRegistryABI,
    functionName: 'lawCount',
  })

  const count = lawCount !== undefined ? Number(lawCount) : 0
  // Laws are 1-indexed based on the contract (id starts at 1, incremented before use)
  const lawIds = Array.from({ length: count }, (_, i) => BigInt(i + 1))

  return (
    <div className="max-w-3xl">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white mb-1">Laws</h1>
        <p className="text-gray-500 text-sm">Enacted legislation stored on-chain via LawRegistry</p>
      </div>

      {countLoading && (
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-20 bg-gray-900 rounded-lg animate-pulse" />
          ))}
        </div>
      )}

      {countError && (
        <div className="bg-red-950 border border-red-800 rounded-lg px-5 py-4 text-red-300 text-sm">
          Failed to load laws. Is the Hardhat node running?
        </div>
      )}

      {!countLoading && !countError && (
        <>
          <p className="text-sm text-gray-500 mb-4">
            Total laws: <span className="text-white font-semibold">{count}</span>
          </p>

          {count === 0 ? (
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-8 text-center text-gray-500">
              No laws enacted yet.
            </div>
          ) : (
            <div className="space-y-3">
              {lawIds.map((id) => (
                <LawRow key={id.toString()} lawId={id} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
