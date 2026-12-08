from pathlib import Path

import pandas as pd

from roi_dct import compression, metrics, segmentation

ROOT = Path(__file__).resolve().parent.parent
DATASET = ROOT / "dataset"
RESULTS = ROOT / "experiments" / "results"


def run_e1(bboxes: pd.DataFrame) -> pd.DataFrame:
    raise NotImplementedError


def run_e2(bboxes: pd.DataFrame) -> pd.DataFrame:
    raise NotImplementedError


def run_e3(e2: pd.DataFrame) -> pd.DataFrame:
    raise NotImplementedError


def main():
    bboxes = pd.read_csv(DATASET / "bboxes.csv")
    test = bboxes[bboxes["split"] == "test"]
    run_e1(test).to_csv(RESULTS / "e1_iou.csv", index=False)
    e2 = run_e2(test)
    e2.to_csv(RESULTS / "e2_quality.csv", index=False)
    run_e3(e2).to_csv(RESULTS / "e3_background.csv", index=False)


if __name__ == "__main__":
    main()
