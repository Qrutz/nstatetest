import { useAccount, usePublicClient } from 'wagmi'
import { useEffect, useState } from 'react'
import { parseAbiItem } from 'viem'
import { CONTRACT_ADDRESSES } from '../contracts/addresses'

interface CitizenMint {
  address: `0x${string}`
  tokenId: bigint
}

function truncateAddress(addr: string): string {
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`
}

export default function Citizens() {
  const { address: connectedAddress } = useAccount()
  const publicClient = usePublicClient()

  const [citizens, setCitizens] = useState<CitizenMint[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!publicClient) return

    const fetchCitizens = async () => {
      setLoading(true)
      setError(null)
      try {
        // Query Transfer events with from = address(0) to find all mints
        const mintLogs = await publicClient.getLogs({
          address: CONTRACT_ADDRESSES.CitizenshipNFT,
          event: parseAbiItem(
            'event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)'
          ),
          args: {
            from: '0x0000000000000000000000000000000000000000',
          },
          fromBlock: 0n,
          toBlock: 'latest',
        })

        // Query burn events (Transfer to address(0)) to identify burned tokens
        const burnLogs = await publicClient.getLogs({
          address: CONTRACT_ADDRESSES.CitizenshipNFT,
          event: parseAbiItem(
            'event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)'
          ),
          args: {
            to: '0x0000000000000000000000000000000000000000',
          },
          fromBlock: 0n,
          toBlock: 'latest',
        })

        const burnedTokenIds = new Set(burnLogs.map((l) => l.args.tokenId?.toString()))

        const activeCitizens: CitizenMint[] = mintLogs
          .filter((l) => l.args.tokenId !== undefined && !burnedTokenIds.has(l.args.tokenId!.toString()))
          .map((l) => ({
            address: l.args.to as `0x${string}`,
            tokenId: l.args.tokenId as bigint,
          }))

        setCitizens(activeCitizens)
      } catch (err) {
        console.error(err)
        setError('Failed to load citizens. Is the Hardhat node running?')
      } finally {
        setLoading(false)
      }
    }

    fetchCitizens()
  }, [publicClient])

  return (
    <div className="max-w-3xl">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white mb-1">Citizens</h1>
        <p className="text-gray-500 text-sm">All active citizenship holders on the network state</p>
      </div>

      {loading && (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-14 bg-gray-900 rounded-lg animate-pulse" />
          ))}
        </div>
      )}

      {error && (
        <div className="bg-red-950 border border-red-800 rounded-lg px-5 py-4 text-red-300 text-sm">
          {error}
        </div>
      )}

      {!loading && !error && (
        <>
          <p className="text-sm text-gray-500 mb-4">
            Total citizens: <span className="text-white font-semibold">{citizens.length}</span>
          </p>

          {citizens.length === 0 ? (
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-8 text-center text-gray-500">
              No citizens minted yet.
            </div>
          ) : (
            <div className="space-y-2">
              {citizens.map((c) => (
                <div
                  key={c.tokenId.toString()}
                  className="bg-gray-900 border border-gray-800 rounded-lg px-5 py-4 flex items-center justify-between"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-gray-600 font-mono w-12">
                      #{c.tokenId.toString()}
                    </span>
                    <span className="font-mono text-sm text-gray-200">
                      {truncateAddress(c.address)}
                    </span>
                    <span className="font-mono text-xs text-gray-600 hidden sm:inline">
                      {c.address}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {connectedAddress?.toLowerCase() === c.address.toLowerCase() && (
                      <span className="bg-indigo-800 text-indigo-200 text-xs px-2 py-0.5 rounded-full font-semibold">
                        You
                      </span>
                    )}
                    <span className="bg-green-900 text-green-300 text-xs px-2 py-0.5 rounded-full">
                      Active
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
