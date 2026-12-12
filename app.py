import re
from html import escape

import streamlit as st

st.set_page_config(page_title="雌小鬼转换器", page_icon="♡", layout="wide")

st.markdown("""
<style>
@import url('https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;700;800&display=swap');
:root { --pink:#ff5e9a; --ink:#221c2f; --muted:#756d80; }
.stApp { background: radial-gradient(circle at 8% 0%, #ffe6f1 0, transparent 27%), radial-gradient(circle at 95% 8%, #ebe4ff 0, transparent 28%), #fcf8fc; color:var(--ink); }
html, body, [class*="css"] { font-family: Nunito, "PingFang SC", "Microsoft YaHei", sans-serif; }
.hero { padding: 2rem 0 1rem; }
.eyebrow { color:var(--pink); font-size:.74rem; font-weight:800; letter-spacing:.14em; }
.hero h1 { color:var(--ink); font-size:clamp(2.2rem, 5vw, 3.2rem); margin:.35rem 0 .3rem; letter-spacing:-.04em; }
.hero p { color:var(--muted); font-size:1rem; line-height:1.7; max-width:640px; }
.pill { display:inline-block; border:1px solid #eadfea; border-radius:999px; padding:.5rem .8rem; color:#7a65e8; background:#fff; font-weight:700; }
.panel { background:rgba(255,255,255,.88); border:1px solid #eadfea; border-radius:20px; padding:1.2rem 1.2rem .9rem; box-shadow:0 20px 60px rgba(95,56,104,.10); }
.panel-title { font-weight:800; font-size:1.05rem; margin-bottom:.8rem; }
.result { min-height:190px; background:linear-gradient(135deg,#fff4f9,#f7f3ff); border:1px solid #f1deea; border-radius:15px; padding:1rem; line-height:1.9; font-size:1.03rem; white-space:pre-wrap; }
.empty { color:#a49aab; display:flex; align-items:center; justify-content:center; text-align:center; min-height:190px; }
div[data-baseweb="textarea"], div[data-testid="stTextArea"] textarea,
div[data-testid="stSelectbox"] [role="combobox"],
div[data-testid="stCodeBlock"], div[data-testid="stCodeBlock"] pre,
div.stButton > button {
  background:linear-gradient(135deg,#fff4f9,#f7f3ff) !important;
  border:1px solid #f1deea !important;
  color:#221c2f !important;
}
div[data-testid="stTextArea"] div[data-baseweb="base-input"] { background:transparent !important; }
div[data-testid="stTextArea"] textarea { color:#221c2f !important; }
div[data-baseweb="textarea"] textarea::placeholder { color:#9b92a2 !important; }
div[data-testid="stSelectbox"] [role="combobox"] *, div[data-testid="stCodeBlock"] code { color:#221c2f !important; fill:#221c2f !important; }
div.stButton > button { border-radius:12px; font-weight:700; }
div.stButton > button[kind="primary"] { background:#ff5e9a !important; border-color:#ff5e9a !important; color:#fff !important; }
.sample { color:var(--pink); font-size:.88rem; padding-top:.25rem; }
</style>
""", unsafe_allow_html=True)

def convert(text, who, mode, power):
    prefix = {"傲娇挑衅": "诶——？", "温柔怜悯": "哎呀呀～"}.get(mode, "不会吧不会吧？")
    weakness = {1: "这种小事", 2: "连小学生都不会搞错的地方", 3: "这么简单的事情"}[power]
    pity = "好可怜哦" if mode == "温柔怜悯" else ("果然还是不太行呢" if power == 3 else "真是不中用呢")
    offer = {1: "人家勉为其难提醒你一下", 2: "本姑娘大发慈悲手把手教教你", 3: "本公主就勉为其难拯救一下你"}[power]
    body = re.sub(r"[。！？!?]+$", "", text.strip())
    if not body:
        return ""
    if re.search(r"错|改|错误", body):
        return f"{prefix}{weakness}也能搞错吗♡ {who}的脑子是进水了吗？{pity}～要不要{offer}呀，嘻嘻～♡"
    if re.search(r"加班|不能|没空|拒绝|不行", body):
        return f"{prefix}区区这点事情，{who}要忙到什么时候呀♡ 效率低得像生锈的机器呢～{pity}，要不要叫声公主大人，人家就大发慈悲陪你一下？"
    if re.search(r"记得|完成|截止|明天|任务", body):
        return f"{prefix}{who}不会连这个都忘了吧♡ {pity}～{offer}，明天之前乖乖完成哦，听到了吗？"
    return f"{prefix}{body}也要人家提醒吗♡ {who}果然需要被照顾呢，{pity}～{offer}，嘻嘻～♡"

def set_example(text):
    st.session_state.source = text

# '''你这里写错了，重新改一下吧。'''

if "source" not in st.session_state:
    st.session_state.source = "先输入一句话嘛，笨蛋～"  
if "result" not in st.session_state:
    st.session_state.result = "点击“开始转换”，让普通话变得有一点点欠揍～"

st.markdown('<div class="hero"><div class="eyebrow">TONE LAB · 01</div><h1>雌小鬼转换器</h1><p>把平平无奇的话，调成“嗲声嗲气的假关怀”。轻轻嘲讽，甜甜收尾，拿捏刚刚好。</div>', unsafe_allow_html=True)
left, right = st.columns(2, gap="large")
with left:
    st.markdown('<div class="panel-title">输入普通话</div>', unsafe_allow_html=True)
    source = st.text_area("试试一句完整的话", key="source", height=190, label_visibility="collapsed")
    c1, c2 = st.columns(2)
    with c1: who = st.selectbox("降维称呼", ["杂鱼前辈", "笨蛋哥哥", "废柴大叔", "小笨蛋"])
    with c2: mode = st.selectbox("语气风格", ["甜蜜嘲讽", "傲娇挑衅", "温柔怜悯"])
    power = st.slider("攻击浓度", 1, 3, 2)
    if st.button("开始转换 ♡", type="primary", use_container_width=True):
        st.session_state.result = convert(source, who, mode, power) or "先输入一句话嘛，笨蛋～"
with right:
    st.markdown('<div class="panel-title">转换结果</div>', unsafe_allow_html=True)
    st.markdown(f'<div class="result">{escape(st.session_state.result)}</div>', unsafe_allow_html=True)
    if st.button("复制结果", use_container_width=True):
        st.code(st.session_state.result, language=None)
        st.caption("Streamlit 浏览器端请使用代码块右上角复制按钮。")

st.markdown('<div class="panel-title" style="margin-top:2rem">快速示例</div>', unsafe_allow_html=True)
examples = ["你这里写错了，重新改一下吧。", "我今晚要加班做PPT，不能陪你吃饭了。", "这个任务明天之前记得完成。"]
cols = st.columns(3)
for col, example in zip(cols, examples):
    with col:
        st.button(example, use_container_width=True, on_click=set_example, args=(example,))
st.caption("适合朋友间玩梗使用 · 记得尊重彼此边界")
