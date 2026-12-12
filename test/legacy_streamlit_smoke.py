from html import escape
from pathlib import Path

from streamlit.testing.v1 import AppTest


def main():
    app_path = Path(__file__).resolve().parents[1] / "app.py"
    app = AppTest.from_file(str(app_path), default_timeout=15).run()
    assert not app.exception, "The Streamlit app did not start cleanly"

    source = "数值 7 < 9 & 5 > 3"
    app.text_area[0].set_value(source)
    next(button for button in app.button if button.label == "开始转换 ♡").click().run()
    assert not app.exception, "The conversion did not complete"
    result = app.session_state["result"]
    assert source in result, "The raw result no longer preserves the user's text"
    rendered = next(item.value for item in app.markdown if item.value.startswith('<div class="result">'))
    assert rendered == f'<div class="result">{escape(result)}</div>', "The HTML result must encode text characters"

    next(button for button in app.button if button.label == "复制结果").click().run()
    assert not app.exception and app.session_state["result"] == result, "The copy path changed the text"
    print("Streamlit startup, literal text rendering, and copy-path checks passed")


if __name__ == "__main__":
    main()
