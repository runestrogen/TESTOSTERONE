// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract AlphaFund is ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 public constant PAYMENT_DELAY = 48 hours;

    address public immutable administrator;
    address public immutable tstToken;

    uint256 public proposalCount;

    enum Status {
        Pending,
        Scheduled,
        Executed,
        Cancelled
    }

    struct Proposal {
        address proposer;
        address recipient;
        address token;
        uint256 amount;
        uint256 executeAfter;
        string description;
        Status status;
    }

    mapping(uint256 => Proposal) public proposals;

    event ProposalSubmitted(
        uint256 indexed proposalId,
        address indexed proposer,
        address indexed recipient,
        address token,
        uint256 amount,
        string description
    );

    event PaymentScheduled(uint256 indexed proposalId, uint256 executeAfter);
    event PaymentExecuted(uint256 indexed proposalId);
    event PaymentCancelled(uint256 indexed proposalId);

    modifier onlyAdministrator() {
        require(msg.sender == administrator, "Not administrator");
        _;
    }

    constructor(address _tstToken) {
        require(_tstToken != address(0), "Invalid TST address");
        require(_tstToken.code.length > 0, "TST must be contract");

        administrator = msg.sender;
        tstToken = _tstToken;
    }

    receive() external payable {}

    function submitProposal(address recipient, address token, uint256 amount, string calldata description)
        external
        returns (uint256)
    {
        require(recipient != address(0), "Invalid recipient");
        require(amount > 0, "Amount must be positive");
        require(bytes(description).length > 0, "Description required");
        require(token == address(0) || token == tstToken, "Unsupported token");

        uint256 proposalId = proposalCount++;

        proposals[proposalId] = Proposal({
            proposer: msg.sender,
            recipient: recipient,
            token: token,
            amount: amount,
            executeAfter: 0,
            description: description,
            status: Status.Pending
        });

        emit ProposalSubmitted(proposalId, msg.sender, recipient, token, amount, description);

        return proposalId;
    }

    function schedulePayment(uint256 proposalId) external onlyAdministrator {
        require(proposalId < proposalCount, "Invalid proposal");

        Proposal storage proposal = proposals[proposalId];

        require(proposal.status == Status.Pending, "Not pending");

        proposal.executeAfter = block.timestamp + PAYMENT_DELAY;
        proposal.status = Status.Scheduled;

        emit PaymentScheduled(proposalId, proposal.executeAfter);
    }

    function cancelPayment(uint256 proposalId) external onlyAdministrator {
        require(proposalId < proposalCount, "Invalid proposal");

        Proposal storage proposal = proposals[proposalId];

        require(proposal.status == Status.Scheduled, "Not scheduled");

        proposal.status = Status.Cancelled;

        emit PaymentCancelled(proposalId);
    }

    function executePayment(uint256 proposalId) external nonReentrant onlyAdministrator {
        require(proposalId < proposalCount, "Invalid proposal");

        Proposal storage proposal = proposals[proposalId];

        require(proposal.status == Status.Scheduled, "Not scheduled");
        require(block.timestamp >= proposal.executeAfter, "Delay not elapsed");

        proposal.status = Status.Executed;
        emit PaymentExecuted(proposalId);

        if (proposal.token == address(0)) {
            (bool success,) = payable(proposal.recipient).call{value: proposal.amount}("");

            require(success, "ETH payment failed");
        } else {
            IERC20(proposal.token).safeTransfer(proposal.recipient, proposal.amount);
        }
    }
}
