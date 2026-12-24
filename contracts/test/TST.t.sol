// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {TST} from "../src/TST.sol";

contract TSTTest is Test {
    TST public token;

    function setUp() public {
        token = new TST();
    }

    function testTokenName() public view {
        assertEq(token.name(), "TESTOSTERONE");
    }

    function testTokenSymbol() public view {
        assertEq(token.symbol(), "TST");
    }

    function testDecimals() public view {
        assertEq(token.decimals(), 18);
    }

    function testTotalSupply() public view {
        assertEq(token.totalSupply(), 100_000_000 * 10 ** 18);
    }

    function testInitialSupplyGoesToDeployer() public view {
        assertEq(token.balanceOf(address(this)), 100_000_000 * 10 ** 18);
    }

    function testTransfer() public {
        address recipient = address(0xBEEF);
        uint256 amount = 100 * 10 ** 18;

        token.transfer(recipient, amount);

        assertEq(token.balanceOf(recipient), amount);
    }

    function testFuzz_TransferConservesSupply(address to, uint256 amount) public {
        vm.assume(to != address(this));
        vm.assume(to != address(0));

        uint256 balance = token.balanceOf(address(this));
        amount = bound(amount, 0, balance);
        uint256 supply = token.totalSupply();

        assertTrue(token.transfer(to, amount));

        assertEq(token.totalSupply(), supply);
        assertEq(token.balanceOf(to), amount);
        assertEq(token.balanceOf(address(this)), balance - amount);
    }

    function testFuzz_TransferRevertsAboveBalance(address to, uint256 amount) public {
        vm.assume(to != address(0));

        uint256 balance = token.balanceOf(address(this));
        amount = bound(amount, balance + 1, type(uint256).max);

        vm.expectRevert();
        token.transfer(to, amount);
        assertEq(token.totalSupply(), 100_000_000 * 10 ** 18);
    }

    function testFuzz_ApproveAndTransferFrom(address spender, address to, uint256 amount) public {
        vm.assume(spender != address(0));
        vm.assume(to != address(0));
        vm.assume(to != address(this));
        vm.assume(spender != to);

        uint256 balance = token.balanceOf(address(this));
        amount = bound(amount, 0, balance);

        assertTrue(token.approve(spender, amount));
        vm.prank(spender);
        assertTrue(token.transferFrom(address(this), to, amount));

        assertEq(token.balanceOf(to), amount);
        assertEq(token.allowance(address(this), spender), 0);
        assertEq(token.totalSupply(), 100_000_000 * 10 ** 18);
    }
}