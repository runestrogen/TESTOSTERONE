// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract TST is ERC20 {
    uint256 public constant TOTAL_SUPPLY = 100_000_000 * 10 ** 18;

    constructor() ERC20("TESTOSTERONE", "TST") {
        _mint(msg.sender, TOTAL_SUPPLY);
    }
}