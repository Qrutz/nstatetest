import { useAccount, usePublicClient, useReadContract, useWriteContract } from 'wagmi'
import { useEffect, useState } from 'react'
import { parseAbiItem, encodeFunctionData } from 'viem'
import { CONTRACT_ADDRESSES } from '../contracts/addresses'
import StateDAOArtifact from '../../../artifacts/contracts/StateDAO.sol/StateDAO.json'
import CitizenshipNFTArtifact from '../../../artifacts/contracts/CitizenshipNFT.sol/CitizenshipNFT.json'

const daoABI = StateDAOArtifact.abi
const citizenABI = CitizenshipNFTArtifact.abi

// ProposalState enum from OpenZeppelin Governor
const PROPOSAL_STATES: Record<number, { label: string; color: string }> = {
  0: { label: 'Pending',   color: 'bg-yellow-900 text-yellow-300' },
  1: { label: 'Active',    color: 'bg-green-900 text-green-300' },
  2: { label: 'Canceled',  color: 'bg-gray-800 text-gray-400' },
  3: { label: 'Defeated',  color: 'bg-red-900 text-red-300' },
  4: { label: 'Succeeded', color: 'bg-blue-900 text-blue-300' },
  5: { label: 'Queued',    color: 'bg-indigo-900 text-indigo-300' },
  6: { label: 'Expired',   color: 'bg-gray-800 text-gray-400' },
  7: { label: 'Executed',  color: 'bg-purple-900 text-purple-300' },
}

interface ProposalEvent {
  proposalId: bigint
  proposer: `0x${string}`
  targets: `0x${string}`[]
  values: bigint[]
  signatures: string[]
  calldatas: `0x${string}`[]
  voteStart: bigint
  voteEnd: bigint
  description: string
}

interface ProposalInfo extends ProposalEvent {
  state: number
  forVotes: bigint
  againstVotes: bigint
  abstainVotes: bigint
}

function truncateId(id: bigint): string {
  const s = id.toString()
  return s.length > 12 ? `${s.slice(0, 6)}...${s.slice(-4)}` : s
}

function truncateAddress(addr: string): string {
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`
}

// Single proposal row that fetches its own state and votes
function ProposalRow({
  proposal,
  isCitizen,
  connectedAddress,
}: {
  proposal: ProposalEvent
  isCitizen: boolean
  connectedAddress: `0x${string}` | undefined
}) {
  const { data: stateData } = useReadContract({
    address: CONTRACT_ADDRESSES.StateDAO,
    abi: daoABI,
    functionName: 'state',
    args: [proposal.proposalId],
  })

  const { data: votesData } = useReadContract({
    address: CONTRACT_ADDRESSES.StateDAO,
    abi: daoABI,
    functionName: 'proposalVotes',
    args: [proposal.proposalId],
  })

  const { data: hasVoted } = useReadContract({
    address: CONTRACT_ADDRESSES.StateDAO,
    abi: daoABI,
    functionName: 'hasVoted',
    args: connectedAddress ? [proposal.proposalId, connectedAddress] : undefined,
    query: { enabled: !!connectedAddress },
  })

  const { writeContract, isPending: isWritePending } = useWriteContract()

  const proposalState = stateData !== undefined ? Number(stateData) : undefined
  const stateInfo = proposalState !== undefined ? PROPOSAL_STATES[proposalState] : undefined

  const votes = votesData as [bigint, bigint, bigint] | undefined
  const againstVotes = votes ? votes[0] : 0n
  const forVotes = votes ? votes[1] : 0n
  const abstainVotes = votes ? votes[2] : 0n

  const canVote = !!connectedAddress && isCitizen && proposalState === 1 && !hasVoted
  const canQueue = proposalState === 4
  const canExecute = proposalState === 5

  const handleVote = (support: number) => {
    writeContract({
      address: CONTRACT_ADDRESSES.StateDAO,
      abi: daoABI,
      functionName: 'castVote',
      args: [proposal.proposalId, support],
    })
  }

  const handleQueue = () => {
    const descHash = encodeFunctionData({
      abi: [{ name: 'keccak256', type: 'function', inputs: [{ name: 's', type: 'string' }], outputs: [{ type: 'bytes32' }], stateMutability: 'pure' }],
      functionName: 'keccak256',
      args: [proposal.description],
    })
    // We need keccak256 of the description — use viem's keccak256
    import('viem').then(({ keccak256, toBytes }) => {
      const descriptionHash = keccak256(toBytes(proposal.description))
      writeContract({
        address: CONTRACT_ADDRESSES.StateDAO,
        abi: daoABI,
        functionName: 'queue',
        args: [proposal.targets, proposal.values, proposal.calldatas, descriptionHash],
      })
    })
    void descHash
  }

  const handleExecute = () => {
    import('viem').then(({ keccak256, toBytes }) => {
      const descriptionHash = keccak256(toBytes(proposal.description))
      writeContract({
        address: CONTRACT_ADDRESSES.StateDAO,
        abi: daoABI,
        functionName: 'execute',
        args: [proposal.targets, proposal.values, proposal.calldatas, descriptionHash],
        value: 0n,
      })
    })
  }

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-lg p-5 space-y-3">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-mono text-xs text-gray-500">ID: {truncateId(proposal.proposalId)}</span>
          {stateInfo && (
            <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${stateInfo.color}`}>
              {stateInfo.label}
            </span>
          )}
        </div>
        <span className="text-xs text-gray-600">
          by {truncateAddress(proposal.proposer)}
        </span>
      </div>

      {/* Description */}
      <p className="text-sm text-gray-300 leading-relaxed line-clamp-3">
        {proposal.description || <em className="text-gray-600">No description</em>}
      </p>

      {/* Vote counts */}
      {votes !== undefined && (
        <div className="flex gap-4 text-xs">
          <span className="text-green-400">For: {forVotes.toString()}</span>
          <span className="text-red-400">Against: {againstVotes.toString()}</span>
          <span className="text-gray-400">Abstain: {abstainVotes.toString()}</span>
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-2 flex-wrap pt-1">
        {canVote && (
          <>
            <button
              onClick={() => handleVote(1)}
              disabled={isWritePending}
              className="px-3 py-1.5 bg-green-800 hover:bg-green-700 text-green-100 text-xs rounded font-semibold transition-colors disabled:opacity-50"
            >
              Vote For
            </button>
            <button
              onClick={() => handleVote(0)}
              disabled={isWritePending}
              className="px-3 py-1.5 bg-red-900 hover:bg-red-800 text-red-100 text-xs rounded font-semibold transition-colors disabled:opacity-50"
            >
              Vote Against
            </button>
            <button
              onClick={() => handleVote(2)}
              disabled={isWritePending}
              className="px-3 py-1.5 bg-gray-700 hover:bg-gray-600 text-gray-100 text-xs rounded font-semibold transition-colors disabled:opacity-50"
            >
              Abstain
            </button>
          </>
        )}
        {!!hasVoted && proposalState === 1 && (
          <span className="text-xs text-indigo-400 italic">You have voted</span>
        )}
        {!isCitizen && !!connectedAddress && proposalState === 1 && (
          <span className="text-xs text-yellow-600 italic">Only citizens can vote</span>
        )}
        {canQueue && (
          <button
            onClick={handleQueue}
            disabled={isWritePending}
            className="px-3 py-1.5 bg-blue-900 hover:bg-blue-800 text-blue-100 text-xs rounded font-semibold transition-colors disabled:opacity-50"
          >
            Queue
          </button>
        )}
        {canExecute && (
          <button
            onClick={handleExecute}
            disabled={isWritePending}
            className="px-3 py-1.5 bg-purple-900 hover:bg-purple-800 text-purple-100 text-xs rounded font-semibold transition-colors disabled:opacity-50"
          >
            Execute
          </button>
        )}
      </div>
    </div>
  )
}

export default function Proposals() {
  const { address: connectedAddress } = useAccount()
  const publicClient = usePublicClient()

  const [proposals, setProposals] = useState<ProposalEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const { data: isCitizen } = useReadContract({
    address: CONTRACT_ADDRESSES.CitizenshipNFT,
    abi: citizenABI,
    functionName: 'isCitizen',
    args: connectedAddress ? [connectedAddress] : undefined,
    query: { enabled: !!connectedAddress },
  })

  useEffect(() => {
    if (!publicClient) return

    const fetchProposals = async () => {
      setLoading(true)
      setError(null)
      try {
        const logs = await publicClient.getLogs({
          address: CONTRACT_ADDRESSES.StateDAO,
          event: parseAbiItem(
            'event ProposalCreated(uint256 proposalId, address proposer, address[] targets, uint256[] values, string[] signatures, bytes[] calldatas, uint256 voteStart, uint256 voteEnd, string description)'
          ),
          fromBlock: 0n,
          toBlock: 'latest',
        })

        const parsed: ProposalEvent[] = logs.map((l) => ({
          proposalId: l.args.proposalId as bigint,
          proposer: l.args.proposer as `0x${string}`,
          targets: l.args.targets as `0x${string}`[],
          values: l.args.values as bigint[],
          signatures: l.args.signatures as string[],
          calldatas: l.args.calldatas as `0x${string}`[],
          voteStart: l.args.voteStart as bigint,
          voteEnd: l.args.voteEnd as bigint,
          description: l.args.description as string,
        }))

        setProposals(parsed.reverse()) // newest first
      } catch (err) {
        console.error(err)
        setError('Failed to load proposals. Is the Hardhat node running?')
      } finally {
        setLoading(false)
      }
    }

    fetchProposals()
  }, [publicClient])

  return (
    <div className="max-w-3xl">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white mb-1">Proposals</h1>
        <p className="text-gray-500 text-sm">Governance proposals from StateDAO</p>
      </div>

      {loading && (
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-32 bg-gray-900 rounded-lg animate-pulse" />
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
            Total proposals: <span className="text-white font-semibold">{proposals.length}</span>
          </p>

          {proposals.length === 0 ? (
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-8 text-center text-gray-500">
              No proposals submitted yet.
            </div>
          ) : (
            <div className="space-y-3">
              {proposals.map((p) => (
                <ProposalRow
                  key={p.proposalId.toString()}
                  proposal={p}
                  isCitizen={!!isCitizen}
                  connectedAddress={connectedAddress}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
