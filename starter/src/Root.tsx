import React from "react";
import { Composition } from "remotion";
import { z } from "zod";
import { Shot } from "./Shot";
import { DEFAULT_PROPS } from "./direction";

// Drag these in Remotion Studio (right panel, Props). Toggle `skeleton` to inspect the 15-joint 3D IK rig!
export const hookSchema = z.object({
  bodyTurn: z.number().min(-1).max(1).step(0.01),
  lampX: z.number().min(-3).max(3).step(0.05),
  cameraAngle: z.number().min(-30).max(30).step(1),
  skeleton: z.boolean(),
});

export const Root: React.FC = () => (
  <Composition
    id="Hook"
    component={Shot}
    schema={hookSchema}
    defaultProps={DEFAULT_PROPS}
    durationInFrames={120}
    fps={30}
    width={1080}
    height={1920}
  />
);
