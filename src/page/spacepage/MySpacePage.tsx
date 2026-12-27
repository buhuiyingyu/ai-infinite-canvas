// 在工作区展示 Entity 主体与当前用户的创作档案。
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import EntityCatalog from "@/page/components/entity/EntityCatalog";
import { EntityEditorProvider } from "@/page/components/entity/EntityEditorProvider";
import ArchiveGallery from "@/page/components/assets/ArchiveGallery";
import { useNavigate } from "react-router";
import React from "react";
import { buildStudioUrl } from "@/app/routes";
import { createUuidV7 } from "@/lib/uuid";
import type { PendingSpaceCanvasCreation } from "./createSpaceCanvas";
import type { CanvasResourceConvertRequest } from "@/api/canvasResources";
import "./spaceArchive.less";

// 以线条页签展示两类个人素材，并复用一次新建画布操作的创建身份以支持失败重试。
export default function MySpacePage() {
  const navigate = useNavigate();
  const pending = React.useRef<(PendingSpaceCanvasCreation & { selectionKey: string }) | null>(null);
  const createLock = React.useRef(false);

  // 按当前选择发起创建、转换和保存；跨页签提交也只能同时执行一次。
  const createCanvas = async (input: CanvasResourceConvertRequest) => {
    if (createLock.current) throw new Error('正在创建画布，请稍候');
    createLock.current = true;
    try {
      const selectionKey = JSON.stringify([input.assetIds ?? [], input.entityIds ?? []]);
      if (pending.current?.selectionKey !== selectionKey) pending.current = { selectionKey, operationId: createUuidV7() };
      // 画布转换与持久化模块只在用户提交后加载，保持空间页首屏轻量。
      const { createSpaceCanvas } = await import('./createSpaceCanvas');
      const created = await createSpaceCanvas(input, pending.current);
      pending.current = null;
      navigate(buildStudioUrl(created));
    } finally {
      createLock.current = false;
    }
  };

  return (
    <section className="mx-auto w-full max-w-[1200px] min-w-0 pt-6 lg:pt-10" aria-label="我的空间">
      <EntityEditorProvider>
        <Tabs defaultValue="entity" className="w-full min-w-0 flex-col gap-0">
          <header className="flex flex-col items-start gap-2 pb-6">
            <h1 className="text-2xl font-semibold">我的空间</h1>
            <p className="text-[13px] text-muted-foreground">Entity 和生成记录都在这里，随时发送到画布继续创作</p>
          </header>
          <div className="w-full border-b border-border">
            <TabsList variant="line" aria-label="空间内容" className="space-content-tabs">
              <TabsTrigger value="entity" className="data-active:text-foreground data-active:after:bg-primary">Entity 库</TabsTrigger>
              <TabsTrigger value="archive" className="data-active:text-foreground data-active:after:bg-primary">创作档案</TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="entity" className="space-entity w-full min-w-0 pt-5">
            <EntityCatalog mode="browse" hideSelection onCreateCanvas={async items => createCanvas({ entityIds: items.map(item => item.entity_id) })} />
          </TabsContent>
          <TabsContent value="archive" className="space-archive w-full min-w-0 pt-5">
            <ArchiveGallery mode="page" onCreateCanvas={async assetIds => createCanvas({ assetIds })} />
          </TabsContent>
        </Tabs>
      </EntityEditorProvider>
    </section>
  );
}
