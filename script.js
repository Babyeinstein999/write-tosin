function humanizeText() {

    const input =
    document.getElementById("inputText").value;

    const style =
    document.getElementById("style").value;

    const result =
    "Humanized (" + style + "): " + input;

    document.getElementById("outputText").value =
    result;
}