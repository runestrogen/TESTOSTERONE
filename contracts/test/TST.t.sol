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
}