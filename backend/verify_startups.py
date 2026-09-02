from pathlib import Path

import pandas as pd


def main() -> None:
    csv_path = Path("data") / "startups.csv"
    startups = pd.read_csv(csv_path)

    record_count = len(startups)
    print(f"Total startup records: {record_count}")
    print(f"Expected 300 records: {record_count == 300}")
    print(f"Column names: {list(startups.columns)}")
    print("First 5 records:")
    print(startups.head())
    print("Missing values:")
    print(startups.isna().sum())


if __name__ == "__main__":
    main()
