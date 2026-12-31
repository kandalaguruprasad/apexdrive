package com.apexdrive.controller;
public final class Steering {
 private Steering(){}
 public static float angle(float x,float y,int rotation){
  float sx=x,sy=y;
  switch(rotation){case 1:sx=y;sy=-x;break;case 2:sx=-x;sy=-y;break;case 3:sx=-y;sy=x;break;}
  if(Math.hypot(sx,sy)<.15)return Float.NaN;
  return (float)Math.toDegrees(Math.atan2(-sx,sy));
 }
 public static float wrap(float angle){return (angle+540)%360-180;}
 public static float input(float angle,float center,float range){
  float v=Math.max(-1,Math.min(1,wrap(angle-center)/range));
  return Math.abs(v)<.02f?0:v;
 }
}
