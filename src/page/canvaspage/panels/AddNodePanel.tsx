import { cn } from "cn";
import React from "react";

import { useUIStore } from "@/stores/uiStore";
import { PanelCard } from "@/components/PanelCard";
import { stopPanelWheelPropagation } from "@/components/panelWheel";
import { useNodeCreation } from "./useNodeCreation";
import NodeCreationMenu, { NODE_CREATION_PANEL_CLASS_NAME } from "./NodeCreationMenu";

// 展示配置中的节点名称与描述，底部“添加”按钮负责切换面板，不另设关闭按钮。
export default function AddNodePanel({
  className,
}: {
  className?: string;
}) {
  const active = useUIStore((s) => s.activePanel);
  const { options, addTaskNode, emptyMessage } = useNodeCreation();

  const mounted = active === "add";
  const panelClassName = ["add-node-panel", className]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      data-ux-panel
      className={cn(panelClassName, "fixed left-[50%] z-30")}
      style={{
        transform: "translateX(-50%)",
        bottom:
          "calc(max(20px, env(safe-area-inset-bottom)) + var(--canvas-action-bar-height, 46px) + 12px)",
      }}
    >
      <>
        {mounted &&
          ((styles: React.CSSProperties) => (
            <div style={styles}>
              <PanelCard
                onWheelCapture={stopPanelWheelPropagation}
                data-ux-panel
                className={cn(NODE_CREATION_PANEL_CLASS_NAME, "w-[min(248px,_calc(100vw_-_32px))] max-h-[calc(100dvh_-_160px)] min-h-0 flex flex-col overflow-hidden")}
                style={{ transformOrigin: "bottom center" }}
              >
                <div className="flex-1 overflow-y-auto min-h-0">
                  <NodeCreationMenu
                    title="添加节点"
                    options={options}
                    emptyMessage={emptyMessage}
                    onSelect={({ schema }) => addTaskNode(schema.kind)}
                  />

                </div>
              </PanelCard>
            </div>
          ))({})}
      </>
    </div>
  );
}
