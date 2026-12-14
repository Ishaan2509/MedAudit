// Renders a cleaned article document as React elements (no HTML strings). Used by the public page and the preview.
import { Fragment, type ReactNode } from "react";
import { cleanDoc, type BlogNode } from "@/lib/blog";

function render(node: BlogNode, key: number): ReactNode {
  const children = node.content?.map(render);
  switch (node.type) {
    case "text":
      return (node.marks ?? []).reduce<ReactNode>((inner, mark) => {
        if (mark.type === "bold") return <strong>{inner}</strong>;
        if (mark.type === "italic") return <em>{inner}</em>;
        if (mark.type === "underline") return <u>{inner}</u>;
        if (mark.type === "strike") return <s>{inner}</s>;
        if (!("attrs" in mark)) return inner;
        const external = /^https?:/i.test(mark.attrs.href);
        return <a href={mark.attrs.href} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{inner}</a>;
      }, node.text);
    case "paragraph": return <p key={key}>{children}</p>;
    case "heading": return node.attrs?.level === 3 ? <h3 key={key}>{children}</h3> : <h2 key={key}>{children}</h2>;
    case "bulletList": return <ul key={key}>{children}</ul>;
    case "orderedList": return <ol key={key} start={node.attrs?.start}>{children}</ol>;
    case "listItem": return <li key={key}>{children}</li>;
    case "blockquote": return <blockquote key={key}>{children}</blockquote>;
    case "horizontalRule": return <hr key={key} />;
    case "hardBreak": return <br key={key} />;
    // eslint-disable-next-line @next/next/no-img-element -- pictures come from the blog's own store at unknown sizes
    case "image": return <img key={key} src={node.attrs?.src} alt={node.attrs?.alt ?? ""} loading="lazy" />;
    default: return null;
  }
}

export function ArticleBody({ content }: { content: BlogNode }) {
  return <div className="article-body">{cleanDoc(content).content?.map((node, index) => <Fragment key={index}>{render(node, index)}</Fragment>)}</div>;
}
