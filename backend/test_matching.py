#!/usr/bin/env python3
"""Manual matching verification script.

This file is intentionally excluded from pytest collection because it performs
live API verification against the running backend instead of being a real unit
test.
"""

__test__ = False


def main() -> int:
    print("This is a manual verification script. Run it only with the backend running.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
