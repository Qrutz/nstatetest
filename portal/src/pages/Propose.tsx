import { useState } from 'react'
import { useAccount, useWriteContract, useReadContract } from 'wagmi'
import { encodeFunctionData, isAddress } from 'viem'
import { CONTRACT_ADDRESSES } from '../contracts/addresses'
import StateDAOArtifact from '../../../artifacts/contracts/StateDAO.sol/StateDAO.json'
import CitizenshipNFTArtifact from '../../../artifacts/contracts/CitizenshipNFT.sol/CitizenshipNFT.json'

const daoABI = StateDAOArtifact.abi
const citizenABI = CitizenshipNFTArtifact.abi

type ProposalType = 'admit_citizen' | 'repeal_law' | 'custom'

export default function Propose() {
  const { address: connectedAddress, isConnected } = useAccount()

  const [proposalType, setProposalType] = useState<ProposalType>('admit_citizen')
  const [description, setDescription] = useState('')
  const [admitAddress, setAdmitAddress] = useState('')
  const [repealLawId, setRepealLawId] = useState('')
  const [customTarget, setCustomTarget] = useState('')
  const [customCalldata, setCustomCalldata] = useState('')
  const [submitError, setSubmitError] = useState<string | null>(null)

  const { writeContract, isPending, isSuccess, error: writeError } = useWriteContract()

  const { data: isCitizen } = useReadContract({
    address: CONTRACT_ADDRESSES.CitizenshipNFT,
    abi: citizenABI,
    functionName: 'isCitizen',
    args: connectedAddress ? [connectedAddress] : undefined,
    query: { enabled: !!connectedAddress },
  })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitError(null)

    let targets: `0x${string}`[] = []
    let values: bigint[] = []
    let calldatas: `0x${string}`[] = []

    try {
      if (proposalType === 'admit_citizen') {
        if (!isAddress(admitAddress)) {
          setSubmitError('Please enter a valid Ethereum address.')
          return
        }
        targets = [CONTRACT_ADDRESSES.CitizenshipNFT]
        values = [0n]
        calldatas = [
          encodeFunctionData({
            abi: citizenABI,
            functionName: 'mint',
            args: [admitAddress as `0x${string}`],
          }),
        ]
      } else if (proposalType === 'repeal_law') {
        const lawId = parseInt(repealLawId)
        if (isNaN(lawId) || lawId <= 0) {
          setSubmitError('Please enter a valid law ID.')
          return
        }
        targets = [CONTRACT_ADDRESSES.LawRegistry]
        values = [0n]
        // LawRegistry repeal(uint256 lawId)
        calldatas = [
          encodeFunctionData({
            abi: [
              {
                name: 'repeal',
                type: 'function',
                inputs: [{ name: 'lawId', type: 'uint256' }],
                outputs: [],
                stateMutability: 'nonpayable',
              },
            ],
            functionName: 'repeal',
            args: [BigInt(lawId)],
          }),
        ]
      } else {
        // Custom
        if (!isAddress(customTarget)) {
          setSubmitError('Please enter a valid target address.')
          return
        }
        const cd = customCalldata.trim() || '0x'
        if (!/^0x[0-9a-fA-F]*$/.test(cd)) {
          setSubmitError('Calldata must be a valid hex string starting with 0x.')
          return
        }
        targets = [customTarget as `0x${string}`]
        values = [0n]
        calldatas = [cd as `0x${string}`]
      }

      if (!description.trim()) {
        setSubmitError('Please enter a description for the proposal.')
        return
      }

      writeContract({
        address: CONTRACT_ADDRESSES.StateDAO,
        abi: daoABI,
        functionName: 'propose',
        args: [targets, values, calldatas, description],
      })
    } catch (err) {
      console.error(err)
      setSubmitError('Failed to encode proposal. Check your inputs.')
    }
  }

  return (
    <div className="max-w-2xl">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white mb-1">New Proposal</h1>
        <p className="text-gray-500 text-sm">Submit a governance proposal to StateDAO</p>
      </div>

      {!isConnected && (
        <div className="bg-yellow-950 border border-yellow-800 rounded-lg px-5 py-4 text-yellow-300 text-sm mb-6">
          Please connect your wallet to submit a proposal.
        </div>
      )}

      {isConnected && !isCitizen && (
        <div className="bg-yellow-950 border border-yellow-800 rounded-lg px-5 py-4 text-yellow-300 text-sm mb-6">
          Only citizens can submit proposals. Your address does not hold a citizenship NFT.
        </div>
      )}

      {isSuccess && (
        <div className="bg-green-950 border border-green-800 rounded-lg px-5 py-4 text-green-300 text-sm mb-6">
          Proposal submitted successfully! Check the Proposals page.
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Proposal type */}
        <div>
          <label className="block text-xs font-semibold text-gray-400 uppercase tracking-widest mb-2">
            Proposal Type
          </label>
          <select
            value={proposalType}
            onChange={(e) => setProposalType(e.target.value as ProposalType)}
            className="w-full bg-gray-900 border border-gray-700 rounded px-3 py-2 text-sm text-gray-100 focus:outline-none focus:border-indigo-600"
          >
            <option value="admit_citizen">Admit Citizen</option>
            <option value="repeal_law">Repeal Law</option>
            <option value="custom">Custom</option>
          </select>
        </div>

        {/* Conditional fields */}
        {proposalType === 'admit_citizen' && (
          <div>
            <label className="block text-xs font-semibold text-gray-400 uppercase tracking-widest mb-2">
              Wallet Address to Admit
            </label>
            <input
              type="text"
              value={admitAddress}
              onChange={(e) => setAdmitAddress(e.target.value)}
              placeholder="0x..."
              className="w-full bg-gray-900 border border-gray-700 rounded px-3 py-2 text-sm text-gray-100 font-mono placeholder-gray-600 focus:outline-none focus:border-indigo-600"
            />
            <p className="mt-1 text-xs text-gray-600">
              This will encode a call to <code>CitizenshipNFT.mint(address)</code>
            </p>
          </div>
        )}

        {proposalType === 'repeal_law' && (
          <div>
            <label className="block text-xs font-semibold text-gray-400 uppercase tracking-widest mb-2">
              Law ID to Repeal
            </label>
            <input
              type="number"
              value={repealLawId}
              onChange={(e) => setRepealLawId(e.target.value)}
              placeholder="1"
              min="1"
              className="w-full bg-gray-900 border border-gray-700 rounded px-3 py-2 text-sm text-gray-100 placeholder-gray-600 focus:outline-none focus:border-indigo-600"
            />
            <p className="mt-1 text-xs text-gray-600">
              This will encode a call to <code>LawRegistry.repeal(uint256)</code>
            </p>
          </div>
        )}

        {proposalType === 'custom' && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-gray-400 uppercase tracking-widest mb-2">
                Target Address
              </label>
              <input
                type="text"
                value={customTarget}
                onChange={(e) => setCustomTarget(e.target.value)}
                placeholder="0x..."
                className="w-full bg-gray-900 border border-gray-700 rounded px-3 py-2 text-sm text-gray-100 font-mono placeholder-gray-600 focus:outline-none focus:border-indigo-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-400 uppercase tracking-widest mb-2">
                Calldata (hex)
              </label>
              <input
                type="text"
                value={customCalldata}
                onChange={(e) => setCustomCalldata(e.target.value)}
                placeholder="0x (empty for ETH transfer)"
                className="w-full bg-gray-900 border border-gray-700 rounded px-3 py-2 text-sm text-gray-100 font-mono placeholder-gray-600 focus:outline-none focus:border-indigo-600"
              />
            </div>
          </div>
        )}

        {/* Description */}
        <div>
          <label className="block text-xs font-semibold text-gray-400 uppercase tracking-widest mb-2">
            Description
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={4}
            placeholder="Describe the purpose and intent of this proposal..."
            className="w-full bg-gray-900 border border-gray-700 rounded px-3 py-2 text-sm text-gray-100 placeholder-gray-600 focus:outline-none focus:border-indigo-600 resize-none"
          />
        </div>

        {/* Errors */}
        {(submitError || writeError) && (
          <div className="bg-red-950 border border-red-800 rounded px-4 py-3 text-red-300 text-sm">
            {submitError || writeError?.message}
          </div>
        )}

        {/* Submit */}
        <button
          type="submit"
          disabled={!isConnected || isPending}
          className="w-full bg-indigo-700 hover:bg-indigo-600 disabled:bg-gray-800 disabled:text-gray-600 text-white font-semibold text-sm px-5 py-3 rounded transition-colors"
        >
          {isPending ? 'Submitting...' : 'Submit Proposal'}
        </button>
      </form>
    </div>
  )
}
