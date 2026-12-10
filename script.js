async function humanizeText() {

    const text =
    document.getElementById("inputText").value;

    const style =
    document.getElementById("style").value;

    const output =
    document.getElementById("outputText");

    output.value = "Humanizing...";

    try {

        const response = await fetch(
            "/api/humanize",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    text,
                    style
                })
            }
        );

        const data = await response.json();

        output.value =
        data.result || "No response returned.";

    } catch (error) {

        output.value =
        "Something went wrong.";

        console.error(error);

    }
}
