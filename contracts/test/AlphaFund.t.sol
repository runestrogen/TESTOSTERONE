// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {AlphaFund} from "../src/AlphaFund.sol";
import {TST} from "../src/TST.sol";

contract AlphaFundTest is Test {
    AlphaFund fund;
    TST token;

    address admin = address(this);
    address proposer = address(0x1234);
    address recipient = address(0x5678);

    function setUp() public {
        token = new TST();
        fund = new AlphaFund(address(token));
    }

    function createScheduledProposal(address paymentToken, uint256 amount) internal returns (uint256 id) {
        id = fund.submitProposal(recipient, paymentToken, amount, "Payment test");

        fund.schedulePayment(id);
        vm.warp(block.timestamp + 48 hours);
    }

    function testAdministratorIsDeployer() public view {
        assertEq(fund.administrator(), admin);
    }

    function testConfiguredTSTAddress() public view {
        assertEq(fund.tstToken(), address(token));
    }

    function testAnyoneCanSubmitProposal() public {
        vm.prank(proposer);

        uint256 id = fund.submitProposal(recipient, address(0), 1 ether, "Community event");

        assertEq(id, 0);

        (
            address submittedBy,
            address paymentRecipient,
            address paymentToken,
            uint256 amount,
            uint256 executeAfter,
            string memory description,
            AlphaFund.Status status
        ) = fund.proposals(id);

        assertEq(submittedBy, proposer);
        assertEq(paymentRecipient, recipient);
        assertEq(paymentToken, address(0));
        assertEq(amount, 1 ether);
        assertEq(executeAfter, 0);
        assertEq(description, "Community event");
        assertEq(uint256(status), uint256(AlphaFund.Status.Pending));
    }

    function testPaymentRequires48HourDelay() public {
        uint256 id = fund.submitProposal(recipient, address(0), 1 ether, "Community event");

        fund.schedulePayment(id);

        vm.expectRevert("Delay not elapsed");
        fund.executePayment(id);
    }

    function testAdministratorCanCancelScheduledPayment() public {
        uint256 id = fund.submitProposal(recipient, address(0), 1 ether, "Community event");

        fund.schedulePayment(id);
        fund.cancelPayment(id);

        (,,,,,, AlphaFund.Status status) = fund.proposals(id);

        assertEq(uint256(status), uint256(AlphaFund.Status.Cancelled));
    }

    function testNonAdministratorCannotSchedulePayment() public {
        uint256 id = fund.submitProposal(recipient, address(0), 1 ether, "Community event");

        vm.prank(proposer);
        vm.expectRevert("Not administrator");
        fund.schedulePayment(id);
    }

    function testExecuteETHPayment() public {
        vm.deal(address(fund), 2 ether);

        uint256 id = createScheduledProposal(address(0), 1 ether);

        uint256 beforeBalance = recipient.balance;
        fund.executePayment(id);

        assertEq(recipient.balance, beforeBalance + 1 ether);
    }

    function testExecuteTSTPayment() public {
        token.transfer(address(fund), 500 ether);

        uint256 id = createScheduledProposal(address(token), 200 ether);

        fund.executePayment(id);

        assertEq(token.balanceOf(recipient), 200 ether);
        assertEq(token.balanceOf(address(fund)), 300 ether);
    }

    function testRejectsUnsupportedTokenAddress() public {
        vm.expectRevert("Unsupported token");

        fund.submitProposal(recipient, address(0x9999), 1 ether, "Unsupported token");
    }

    function testConstructorRejectsZeroTSTAddress() public {
        vm.expectRevert("Invalid TST address");
        new AlphaFund(address(0));
    }

    function testConstructorRejectsNonContractTSTAddress() public {
        vm.expectRevert("TST must be contract");
        new AlphaFund(address(0x1234));
    }

    function testRejectsEmptyDescription() public {
        vm.expectRevert("Description required");

        fund.submitProposal(recipient, address(0), 1 ether, "");
    }

    function testNonAdministratorCannotExecutePayment() public {
        uint256 id = createScheduledProposal(address(0), 1 ether);

        vm.deal(address(fund), 2 ether);

        vm.prank(proposer);
        vm.expectRevert("Not administrator");
        fund.executePayment(id);
    }

    function testCancelledPaymentCannotExecute() public {
        uint256 id = fund.submitProposal(recipient, address(0), 1 ether, "Cancelled payment");

        fund.schedulePayment(id);
        fund.cancelPayment(id);
        vm.warp(block.timestamp + 48 hours);

        vm.expectRevert("Not scheduled");
        fund.executePayment(id);
    }

    function testPaymentCannotExecuteTwice() public {
        vm.deal(address(fund), 2 ether);

        uint256 id = createScheduledProposal(address(0), 1 ether);

        fund.executePayment(id);

        vm.expectRevert("Not scheduled");
        fund.executePayment(id);
    }

    function testInsufficientETHRevertsSafely() public {
        uint256 id = createScheduledProposal(address(0), 1 ether);

        vm.expectRevert("ETH payment failed");
        fund.executePayment(id);

        (,,,,,, AlphaFund.Status status) = fund.proposals(id);

        assertEq(uint256(status), uint256(AlphaFund.Status.Scheduled));
    }

    function testCannotScheduleNonexistentProposal() public {
        vm.expectRevert("Invalid proposal");
        fund.schedulePayment(999);
    }

    function testRejectsZeroRecipient() public {
        vm.expectRevert("Invalid recipient");

        fund.submitProposal(address(0), address(0), 1 ether, "Invalid recipient");
    }

    function testRejectsZeroAmount() public {
        vm.expectRevert("Amount must be positive");

        fund.submitProposal(recipient, address(0), 0, "Zero amount");
    }

    function testNonAdministratorCannotCancelPayment() public {
        uint256 id = fund.submitProposal(recipient, address(0), 1 ether, "Permission test");

        fund.schedulePayment(id);

        vm.prank(proposer);
        vm.expectRevert("Not administrator");
        fund.cancelPayment(id);
    }

    function testCannotCancelNonexistentProposal() public {
        vm.expectRevert("Invalid proposal");
        fund.cancelPayment(999);
    }

    function testCannotExecuteNonexistentProposal() public {
        vm.expectRevert("Invalid proposal");
        fund.executePayment(999);
    }
}
