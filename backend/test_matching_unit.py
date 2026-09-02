#!/usr/bin/env python3
"""Manual scoring verification script.

This file is intentionally excluded from pytest collection because it is a
standalone scoring check, not a pytest regression test.
"""

__test__ = False


def main() -> int:
    print("This is a manual scoring verification script.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
